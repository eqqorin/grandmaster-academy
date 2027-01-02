"""Fit a small quantized correction to Crownforge's frozen classical score."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

import chess
import numpy as np
import torch
from torch import nn

from train_nnue import K

MAGIC = b"GMADEL01"
DUAL_MAGIC = b"GMADEL02"
WIDTH = 32
# Keep the model an adjustment, even with a grossly atypical position.
CAP = 112
MODEL_BYTES = (768 + 1) * WIDTH * 2 + WIDTH * 2 + 4 + len(MAGIC)


def features(fen):
    b = chess.Board(fen)
    if not b.is_valid() or b.is_check() or len(b.piece_map()) < 7:
        raise ValueError("Expected a legal quiet position with at least seven pieces")
    ids = tuple(sorted(((p.piece_type - 1) + 6 * (p.color != b.turn)) * 64 +
                       (sq ^ (0 if b.turn else 56)) for sq, p in b.piece_map().items()))
    return ids, 1 if b.turn else -1


def sparse_row(ids):
    """At most 32 occupied squares. 768 is a padding column discarded at expansion."""
    if len(ids) > 32 or any(i < 0 or i >= 768 for i in ids):
        raise ValueError("Invalid piece features")
    return np.asarray(ids + (768,) * (32 - len(ids)), dtype=np.int16).tobytes()


def batch(rows):
    x = torch.zeros((len(rows), 769), dtype=torch.float32)
    x.scatter_(1, rows.long(), 1.)
    return x[:, :768].contiguous()


def load(path, probe):
    # Stream JSON instead of retaining nested objects. Dict insertion order
    # keeps the deduplication keys aligned with the scores and partitions.
    inputs, targets, raw = {}, [], []
    groups, partitions = {}, {"train": [], "valid": [], "test": []}
    with path.open() as stream:
        header = json.loads(next(stream))
        footer = None
        for line in stream:
            row = json.loads(line)
            if footer is not None:
                raise ValueError("Extra rows after footer")
            if isinstance(row, dict):
                footer = row
                continue
            part, group, fen, cp = row
            if (not 0 <= group < len(header["openings"]) or part not in partitions
                    or groups.setdefault(group, part) != part):
                raise ValueError("Bad group or training and evaluation overlap")
            ids, side = features(fen)
            key = sparse_row(ids)
            if key in inputs or not -700 <= cp <= 700:
                raise ValueError("Invalid or duplicate input")
            partitions[part].append(len(inputs))
            inputs[key] = None
            raw.append(fen)
            targets.append(cp * side)
    if (not footer or not footer.get("complete") or len(groups) != len(header["openings"]) or
            len(set(header["openings"])) != len(header["openings"])):
        raise ValueError("Incomplete set of opening groups")
    if any(not ids or footer["counts"][k] != len(ids) for k, ids in partitions.items()):
        raise ValueError("Empty or incomplete partition")
    x = np.empty((len(inputs), 32), dtype=np.int16)
    for i, key in enumerate(inputs):
        x[i] = np.frombuffer(key, dtype=np.int16)
    del inputs
    base = []
    for start in range(0, len(raw), 8192):
        chunk = raw[start:start+8192]
        text = "\n".join(chunk) + "\n"
        scores = subprocess.run([str(probe.resolve())], input=text, text=True, check=True,
                                stdout=subprocess.PIPE).stdout.splitlines()
        if len(scores) != len(chunk):
            raise ValueError("Incomplete evaluator output")
        for line in scores:
            value, correction = map(int, line.split())
            if correction:
                raise ValueError("Use the default eval_probe without a correction")
            base.append(value)
    return (torch.from_numpy(x), torch.tensor(base, dtype=torch.float32),
            torch.tensor(targets, dtype=torch.float32), partitions, raw)


def infer(model, rows):
    return torch.cat([model(batch(chunk)) for chunk in rows.split(2048)])


def integer(x, scale, bound):
    real = (x * scale).clamp(-bound, bound)
    return real + (real.round() - real).detach()


class Correction(nn.Module):
    def __init__(self, dual=False):
        super().__init__()
        self.dual = dual
        self.ft = nn.Linear(768, WIDTH)
        self.head = nn.Linear(WIDTH * (2 if dual else 1), 1)
        if dual:
            # The second view swaps colors and reflects ranks. Indexing is an
            # involution, so the same permutation also reconstructs the first.
            other = [((i + 384) % 768) ^ 56 for i in range(768)]
            self.register_buffer("opposite", torch.tensor(other), persistent=False)
        with torch.no_grad():
            self.ft.bias.fill_(.25)
            self.head.bias.zero_()

    def weights(self):
        return (integer(self.ft.weight, 127, 992), integer(self.ft.bias, 127, 992),
                integer(self.head.weight, 256, 1024), integer(self.head.bias, 32768, 1000000))

    def forward(self, x):
        ft, b, out, offset = self.weights()
        a = nn.functional.linear(x, ft, b).clamp(0, 127)
        if self.dual:
            other = nn.functional.linear(x.index_select(1, self.opposite), ft, b).clamp(0, 127)
            a = torch.cat((a, other), dim=1)
        cp = nn.functional.linear(a, out, offset).flatten() / 64
        rounded = cp.sign() * (cp.abs() + .5).floor()
        return (cp + (rounded - cp).detach()).clamp(-CAP, CAP)

    @torch.no_grad()
    def export(self):
        ft, b, out, offset = self.weights()
        parts = [(ft.T, "<i2"), (b, "<i2"), (out, "<i2"), (offset, "<i4")]
        magic = DUAL_MAGIC if self.dual else MAGIC
        data = magic + b"".join(w.numpy().astype(t).tobytes() for w, t in parts)
        assert len(data) == MODEL_BYTES + (2 * WIDTH if self.dual else 0)
        return data


def errors(pred, y):
    return dict(mae_cp=round((pred - y).abs().mean().item(), 3),
                expected_score_mse=round(((torch.sigmoid(pred*K) - torch.sigmoid(y*K))**2)
                                         .mean().item(), 7))


def half_score(raw):
    """Match signed integer division in search while retaining the gradient."""
    half = raw * .5
    return half + (half.trunc() - half).detach()


def train(args):
    torch.set_num_threads(args.threads)
    torch.manual_seed(args.seed)
    torch.use_deterministic_algorithms(True)
    x, base, truth, parts, fens = load(args.input, args.probe)
    train_ids, valid, test = [torch.tensor(parts[k]) for k in ("train", "valid", "test")]
    print("Samples", {k: len(v) for k, v in parts.items()}, flush=True)
    active = base.abs() <= 700
    model = Correction(dual=args.dual)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=.03)
    best, chosen, state = float("inf"), None, None
    for epoch in range(1, args.epochs + 1):
        order = train_ids[torch.randperm(len(train_ids))]
        for ids in order.split(512):
            adj = model(batch(x[ids])) * active[ids]
            if args.train_half:
                adj = half_score(adj)
            y = base[ids] + adj
            error = (torch.sigmoid(y*K) - torch.sigmoid(truth[ids]*K)).square().mean()
            loss = error + .015 * (adj / 200).square().mean()
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            optimizer.step()
        with torch.no_grad():
            adjustment = infer(model, x[valid]) * active[valid]
            if args.train_half:
                adjustment = half_score(adjustment)
            score = errors(base[valid] + adjustment, truth[valid])["expected_score_mse"]
            if score < best:
                best, chosen = score, epoch
                state = {k: v.detach().clone() for k, v in model.state_dict().items()}
            print("epoch", epoch, "validation", score, flush=True)
    model.load_state_dict(state)
    with torch.no_grad():
        if args.validation_only:
            if args.parity:
                raise ValueError("Validation-only trials cannot export all-position parity scores")
            delta = infer(model, x[valid])
            score = errors(base[valid] + half_score(delta)*active[valid], truth[valid])
            print("fixed half validation", score)
        else:
            delta = infer(model, x)
            # Select the attenuation on validation groups only. Rust signed
            # integer division truncates toward zero, including negative values.
            def adjusted(ids, gain):
                return base[ids] + torch.trunc(delta[ids] * gain) * active[ids]

            scan = {gain: errors(adjusted(valid, gain), truth[valid])
                    for gain in (0., .25, .5, .75, 1.)}
            gain = .5 if args.train_half else min(scan, key=lambda g: scan[g]["expected_score_mse"])
            print("validation", scan)
            print("gain", gain, "test", errors(adjusted(test, gain), truth[test]),
                  "test base", errors(base[test], truth[test]))
        # Export raw scores for cross-language checks. Gain is an explicit
        # experimental search choice, never loaded dynamically by the site.
        data = model.export()
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("xb") as stream:
            stream.write(data)
        if args.parity:
            with args.parity.open("x") as stream:
                for fen, a, b in zip(fens, base.int().tolist(), delta.int().tolist()):
                    print(json.dumps([fen, a, b]), file=stream)
        print("epoch selected", chosen, "bytes", len(data), "sha256", hashlib.sha256(data).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("input", "probe", "out"):
        parser.add_argument("--" + arg, type=Path, required=True)
    parser.add_argument("--parity", type=Path)
    parser.add_argument("--epochs", type=int, default=24)
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--seed", type=int, default=773)
    parser.add_argument("--lr", type=float, default=.0025)
    parser.add_argument("--dual", action="store_true",
                        help="Use both 32-unit views with a shared feature transform")
    parser.add_argument("--train-half", action="store_true",
                        help="Train and choose the checkpoint at the search engine's half gain")
    parser.add_argument("--validation-only", action="store_true",
                        help="Report validation at half gain without computing network metrics on test groups")
    args = parser.parse_args()
    if args.validation_only and args.parity:
        parser.error("Do not use --parity with --validation-only")
    if min(args.epochs, args.threads) < 1 or not 0 < args.lr < 1:
        parser.error("Positive threads and epochs, learning rate between zero and one")
    train(args)
