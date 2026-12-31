#!/usr/bin/env python3
"""Train and export the exact quantized GMA v1 side-to-move evaluator."""
import argparse
import json
import math
from pathlib import Path
import random

import chess
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

MAGIC = b"GMANET01"
NET_SIZE = 402092
K = math.log(10) / 400  # Same expected-score curve as the M4 tuner.
OUTCOMES = {"1": 1., "1.0": 1., "1-0": 1., "0": 0., "0.0": 0., "0-1": 0.,
            "0.5": .5, "1/2-1/2": .5, "*": None, "": None}


def parse(line, pov="white"):
    """Return (fen, active feature IDs, WDL target, outcome present)."""
    if line.startswith("{"):
        row = json.loads(line)
        row = row.get("sample", row)
        if row.get("mate_in") is not None or row.get("multi_pv", 1) != 1:
            return None
        if row.get("engine") and "stockfish" not in row["engine"].lower():
            return None
        fen = row["fen"]
        cp = row.get("stockfish_cp", row.get("score_cp", row.get("scoreCp")))
        result = row.get("result", row.get("game_result"))
    else:
        fen, cp, result = (field.strip() for field in line.split("|"))
    if result is None:
        result = "*"
    outcome = OUTCOMES[str(result)]
    cp = float(cp)
    if not math.isfinite(cp) or abs(cp) > 20000:
        raise ValueError("invalid score")
    board = chess.Board(fen)
    if not board.is_valid():
        raise ValueError("invalid position")
    black = board.turn == chess.BLACK
    if black:
        if pov == "white":
            cp = -cp
        if outcome is not None:
            outcome = 1 - outcome
    teacher = 1 / (1 + math.exp(-K * cp))
    # Unknown outcomes (raw Academy rows, unfinished games) are never draws.
    target = teacher if outcome is None else 0.7 * teacher + 0.3 * outcome
    features = tuple(sorted(
        (6 * int(piece.color != board.turn) + piece.piece_type - 1) * 64
        + (square ^ (56 if black else 0))
        for square, piece in board.piece_map().items()))
    return fen, features, target, outcome is not None


def dataset(paths, pov, seed):
    # Deduplicate by the actual NN input, including color-reversed twins.
    seen, rows, skipped = set(), [], 0
    for path in paths:
        with path.open(encoding="utf-8-sig") as stream:
            for number, line in enumerate(stream, 1):
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                try:
                    row = parse(line, pov)
                except (KeyError, ValueError, TypeError, AttributeError) as exc:
                    raise ValueError(f"{path} line {number}: {exc}") from exc
                if row is None or row[1] in seen:
                    skipped += 1
                    continue
                seen.add(row[1])
                rows.append(row)
    if len(rows) < 2:
        raise ValueError("Need at least two distinct labeled positions")
    random.Random(seed).shuffle(rows)
    held = max(1, len(rows) // 10)
    print(f"train={len(rows)-held} validation={held} known_outcomes={sum(r[3] for r in rows)} "
          f"skipped_or_duplicate={skipped}", flush=True)
    features = np.full((len(rows), 32), 768, dtype=np.int64)
    for i, (_, ids, _, _) in enumerate(rows):
        features[i, :len(ids)] = ids
    return (torch.from_numpy(features), torch.tensor([r[2] for r in rows]),
            [r[0] for r in rows[:min(held, 64)]], held)


def quantize(x, scale, limit):
    """Rounded integer values with a straight-through gradient."""
    y = (x * scale).clamp(-limit, limit)
    return y + (y.round() - y).detach()


class NNUE(nn.Module):
    def __init__(self):
        super().__init__()
        self.ft = nn.Linear(768, 256)
        self.hidden = nn.Linear(256, 32)
        self.out = nn.Linear(32, 1)
        # Keep a stable material prior inside the network, especially when the
        # corpus is mostly balanced. The remaining channels learn corrections.
        with torch.no_grad():
            self.ft.bias.zero_()
            self.hidden.bias.zero_()
            self.out.bias.zero_()
            self.ft.weight[:2].zero_()
            units = torch.tensor([5., 16., 17., 25., 45., 0.]).repeat_interleave(64)
            self.ft.weight[0] = torch.cat([units, -units]) / 127
            self.ft.weight[1] = -self.ft.weight[0]
            self.hidden.weight[:6].zero_()
            self.hidden.weight[:, :2].zero_()
            self.hidden.weight[:3, 0] = 1.
            self.hidden.weight[3:6, 1] = 1.
            self.out.weight[0, :3] = 106 / 64
            self.out.weight[0, 3:6] = -106 / 64

    def tensors(self):
        return (quantize(self.ft.weight, 127, 992), quantize(self.ft.bias, 127, 992),
                quantize(self.hidden.weight, 64, 127), quantize(self.hidden.bias, 8128, 1000000),
                quantize(self.out.weight, 64, 127), quantize(self.out.bias, 8128, 1000000))

    def forward(self, ids):
        ft, bias, w, b, out, offset = self.tensors()
        x = torch.zeros((len(ids), 769), device=ids.device).scatter_(1, ids, 1.)[:, :768]
        acc = F.linear(x, ft, bias).clamp(0, 127)
        z = F.linear(acc, w, b) / 64
        z = (z + ((z + .5).floor() - z).detach()).clamp(0, 127)
        cp = F.linear(z, out, offset).flatten() * (512 / 8128)
        return cp.clamp(-20000, 20000)

    @torch.no_grad()
    def mask_prior(self):
        self.ft.weight.grad[:2].zero_()
        self.ft.bias.grad[:2].zero_()
        self.hidden.weight.grad[:6].zero_()
        self.hidden.weight.grad[:, :2].zero_()
        self.hidden.bias.grad[:6].zero_()
        self.out.weight.grad[:, :6].zero_()

    @torch.no_grad()
    def export(self):
        ft, bias, w, b, out, offset = self.tensors()
        arrays = [(ft.T, "<i2"), (bias, "<i2"), (w, "i1"), (b, "<i4"),
                  (out, "i1"), (offset, "<i4")]
        blob = MAGIC + b"".join(x.cpu().numpy().astype(t).tobytes() for x, t in arrays)
        assert len(blob) == NET_SIZE
        return blob


@torch.no_grad()
def restore(model, source):
    """Read the deployed binary directly, never deserialize a pickle."""
    data = source.read_bytes()
    if len(data) != NET_SIZE or data[:8] != MAGIC:
        raise ValueError("Invalid production model")
    offset = len(MAGIC)
    for param, fmt, scale in [
        (model.ft.weight, "<i2", 127), (model.ft.bias, "<i2", 127),
        (model.hidden.weight, "i1", 64), (model.hidden.bias, "<i4", 8128),
        (model.out.weight, "i1", 64), (model.out.bias, "<i4", 8128),
    ]:
        values = np.frombuffer(data, fmt, count=param.numel(), offset=offset)
        offset += values.nbytes
        values = torch.from_numpy(values.astype("float32")) / scale
        param.copy_(values.view(768, 256).T if param is model.ft.weight else values.view_as(param))
    if model.export() != data:
        raise ValueError("Weight round-trip failed")


def train(args):
    torch.manual_seed(args.seed)
    torch.set_num_threads(args.threads)
    torch.set_float32_matmul_precision("highest")
    device = args.device
    ids, labels, fens, held = dataset(args.inputs, args.pov, args.seed)
    ids, labels = ids.to(device), labels.to(device)
    model = NNUE()
    if getattr(args, "resume_net", None):
        restore(model, args.resume_net)
    model = model.to(device)
    # No decoupled weight decay on frozen prior weights. AdamW regularizes
    # dense biases, and the held-out loss selects the exported epoch.
    optimizer = torch.optim.AdamW([
        {"params": [model.ft.weight, model.hidden.weight, model.out.weight], "weight_decay": 0.},
        {"params": [model.ft.bias, model.hidden.bias, model.out.bias], "weight_decay": .01}
    ], lr=args.lr)
    best = math.inf
    for epoch in range(1, args.epochs + 1):
        model.train()
        indices = torch.randperm(len(ids) - held, device=device) + held
        for batch in indices.split(args.batch_size):
            optimizer.zero_grad(set_to_none=True)
            prediction = model(ids[batch])
            loss = F.binary_cross_entropy_with_logits(prediction * K, labels[batch])
            loss.backward()
            model.mask_prior()
            optimizer.step()
        model.eval()
        with torch.no_grad():
            cp = torch.cat([model(batch) for batch in ids[:held].split(args.batch_size)])
            cp = cp.sign() * (cp.abs() + .5).floor()
            score = F.mse_loss(torch.sigmoid(cp * K), labels[:held]).item()
            if not math.isfinite(score):
                raise RuntimeError("nonfinite validation loss")
            if score < best:
                best = score
                args.out.parent.mkdir(parents=True, exist_ok=True)
                tmp = args.out.with_suffix(".nnue.tmp")
                tmp.write_bytes(model.export())
                tmp.replace(args.out)
                if args.parity:
                    args.parity.parent.mkdir(parents=True, exist_ok=True)
                    args.parity.write_text(json.dumps(list(zip(fens, cp[:len(fens)].int().tolist()))))
            print(f"epoch={epoch} validation_wdl_mse={score:.6f} best={best:.6f}", flush=True)
    print(f"Saved {args.out} ({NET_SIZE} bytes)", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", type=Path, nargs="+")
    parser.add_argument("--pov", choices=["white", "stm"], default="white",
                        help="CP perspective only. Results are always White-relative.")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=1024)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--lr", type=float, default=.0015)
    parser.add_argument("--seed", type=int, default=55)
    parser.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1]/"net/gma-net-v1.nnue")
    parser.add_argument("--parity", type=Path, help="Local JSON reference for WASM parity checks")
    parser.add_argument("--resume-net", type=Path, help="Warm-start from verified production weights")
    args = parser.parse_args()
    if min(args.epochs, args.batch_size, args.threads) < 1 or not 0 < args.lr < 1:
        parser.error("Positive epochs, batch size, threads and learning rate (<1) required")
    train(args)
