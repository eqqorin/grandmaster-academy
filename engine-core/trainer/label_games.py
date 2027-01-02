"""Label quiet leaves from archived Crownforge self-play for offline evaluation trials."""
from argparse import ArgumentParser
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from hashlib import file_digest
import json
from pathlib import Path
from random import Random
import sys

import chess
import chess.engine
import chess.pgn

CORE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(CORE / "scripts"))
from gauntlet import configure

RECORDS = ("baseline", "response", "select", "shelter", "blend", "allsearch",
           "combined", "pulse-time", "bridge-time")


EXTRA = ("residual/delta-internal", "residual/twin-internal",
         "expansion/delta-clock", "expansion/screen", "expansion/root-retreat",
         "expansion/retreat-time", "expansion/complete-control")


# A third cohort. Only offline Crownforge self-play is eligible.
FOLLOWUP = tuple("expansion/" + name for name in (
    "pressure-controlnative", "trend-controlnative", "expanded-controlnative",
    "calibrated-controlnative", "trendguard-controlnative", "expanded-oldnet", "expanded-quick",
))


def trajectories(records=RECORDS):
    groups = defaultdict(list)
    for name in records:
        folder = CORE / "experiments"
        if name != "baseline" and "/" not in name:
            folder /= "search"
        with (folder / (name + ".pgn")).open() as stream:
            while (game := chess.pgn.read_game(stream)) is not None:
                if (game.errors or game.board().fen() != chess.STARTING_FEN or
                        not all(game.headers[side].startswith("gma-engine-")
                                for side in ("White", "Black"))):
                    raise ValueError("Expected only legal Crownforge self-play")
                board = game.board()
                moves = list(game.mainline_moves())
                for move in moves[:16]:
                    board.push(move)
                if len(moves) <= 16 or game.headers["OpeningPlies"] != "16":
                    raise ValueError("Invalid opening")
                groups[board.board_fen()].append((board.fen(), moves[16:]))
    return groups


def candidates(games, seed, branches=0):
    rng = Random(seed)
    seen = set()
    for fen, line in games:
        b = chess.Board(fen)
        for ply, move in enumerate(line):
            if ply >= 120 or len(b.piece_map()) < 7:
                break
            if ply >= 4 and b.halfmove_clock < 50 and not b.is_check():
                key = (b.board_fen(), b.turn)
                if key not in seen:
                    seen.add(key)
                    yield b.copy(stack=False)
                    # Sample sibling moves to cover positions both engines avoided.
                    if branches or rng.random() < .7:
                        other = sorted((m for m in b.legal_moves if m != move and
                                       not m.promotion and not b.is_capture(m)), key=chess.Move.uci)
                        choices = (rng.sample(other, min(len(other), branches)) if branches
                                   else [rng.choice(other)] if other else [])
                        for alternative in choices:
                            child = b.copy(stack=False)
                            child.push(alternative)
                            if not child.is_check() and not child.is_game_over():
                                yield child
            b.push(move)


def settled(board, info):
    """Transfer a side-to-move score through forced exchanges to the first quiet leaf."""
    cp = info["score"].white().score()
    if cp is None or abs(cp) > 700:
        return None
    for move in info["pv"][:8]:
        if not board.is_legal(move):
            raise ValueError("Illegal reference line")
        if not (board.is_check() or board.is_capture(move) or move.promotion or board.gives_check(move)):
            if len(board.piece_map()) >= 7 and not board.is_game_over():
                return board.fen(), cp
            return None
        board.push(move)
    return None


def label_chunk(args):
    binary, nodes, groups, branches = args
    result = []
    with chess.engine.SimpleEngine.popen_uci(str(binary), timeout=60) as engine:
        configure(engine, True)
        for group_id, games in groups:
            token = object()
            rows = []
            for b in candidates(games, group_id, branches):
                info = engine.analyse(b, chess.engine.Limit(nodes=nodes), game=token)
                row = settled(b, info)
                if row:
                    rows.append(row)
            result.append((group_id, rows))
    return result


def partition(group):
    return "test" if group % 10 == 0 else "valid" if group % 10 == 1 else "train"


def canonical_input(b):
    return b.board_fen() if b.turn else b.mirror().board_fen()


def extend(rows, keys, binary, args, previous=None):
    """Require the original partition assignment and compatible teacher labels."""
    header, *samples, footer = rows
    expected = dict(teacher=binary, nodes=args.nodes, seed=args.seed, openings=keys)
    if previous is not None:
        expected.update(previous)
    if header != expected or not footer.get("complete"):
        raise ValueError("Mismatched or incomplete original labels")
    counts = defaultdict(int)
    seen = set()
    for part, group, fen, cp in samples:
        if not 0 <= group < len(keys) or part != partition(group) or abs(cp) > 700:
            raise ValueError("Invalid original label")
        b = chess.Board(fen)
        key = canonical_input(b)
        if key in seen or not b.is_valid() or b.is_check() or len(b.piece_map()) < 7:
            raise ValueError("Invalid or duplicate original input")
        seen.add(key)
        counts[part] += 1
    if (counts != footer["counts"] or len(counts) != 3
            or {row[1] for row in samples} != set(range(len(keys)))):
        raise ValueError("Incomplete original partitions")
    return samples, seen, counts


def make_labels(args):
    groups = trajectories()
    keys = sorted(groups)
    Random(args.seed).shuffle(keys)
    with args.teacher.open("rb") as file:
        binary = file_digest(file, "sha256").hexdigest()
    initial, seen, counts = [], set(), defaultdict(int)
    offset = 0
    followup = getattr(args, "followup", False)
    previous = None
    if args.extend:
        if followup:
            # Reconstruct the exact earlier order before admitting new games.
            previous = dict(original_groups=len(keys), branches=4)
            extra = sorted(trajectories(EXTRA))
            Random(args.seed + 1).shuffle(extra)
            keys.extend(extra)
        with args.extend.open() as file:
            initial, seen, counts = extend(map(json.loads, file), keys, binary, args, previous)
        groups = trajectories(FOLLOWUP if followup else EXTRA)
        if not groups or len(set(keys)) != len(keys) or set(groups).intersection(keys):
            raise ValueError("Expansion must use distinct opening groups")
        more = sorted(groups)
        Random(args.seed + (2 if followup else 1)).shuffle(more)
        offset = len(keys)
        keys.extend(more)
    work = [(i, groups[key]) for i, key in enumerate(keys) if i >= offset]
    print(f"{len(work)} openings, {sum(map(len, groups.values()))} games", flush=True)
    chunks = [(args.teacher.resolve(), args.nodes, work[i:i + 3], args.branches)
              for i in range(0, len(work), 3)]
    args.out.parent.mkdir(exist_ok=True, parents=True)
    with args.out.open("x") as stream, ProcessPoolExecutor(max_workers=args.jobs) as pool:
        meta = dict(teacher=binary, nodes=args.nodes, seed=args.seed, openings=keys)
        if args.extend:
            meta.update(original_groups=offset, branches=args.branches)
            if previous is not None:
                meta["previous"] = previous
        print(json.dumps(meta), file=stream, flush=True)
        for row in initial:
            print(json.dumps(row), file=stream)
        for chunk in pool.map(label_chunk, chunks):
            for group, rows in chunk:
                for fen, cp in rows:
                    b = chess.Board(fen)
                    # Exclude duplicates including vertical reflections with opposite colors.
                    canonical = canonical_input(b)
                    if canonical in seen:
                        continue
                    seen.add(canonical)
                    part = partition(group)
                    counts[part] += 1
                    print(json.dumps([part, group, fen, cp]), file=stream)
            stream.flush()
            print(chunk[-1][0] + 1, dict(counts), flush=True)
        print(json.dumps({"complete": True, "counts": counts}), file=stream)
    with args.out.open("rb") as file:
        print(file_digest(file, "sha256").hexdigest())


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("--teacher", required=True, type=Path)
    p.add_argument("--out", required=True, type=Path)
    p.add_argument("--seed", type=int, default=62471)
    p.add_argument("--nodes", type=int, default=3200)
    p.add_argument("--jobs", type=int, default=3)
    p.add_argument("--extend", type=Path, help="Keep original quiet labels and add disjoint self-play")
    p.add_argument("--branches", type=int, default=0, help="Alternative moves per new position")
    p.add_argument("--followup", action="store_true",
                   help="Extend the four-branch expansion with the next seven self-play archives")
    args = p.parse_args()
    if args.followup and not args.extend:
        p.error("--followup needs the previous expansion via --extend")
    if not 0 <= args.branches <= 32 or bool(args.extend) != bool(args.branches):
        p.error("Set --extend and --branches 1..32 together")
    if args.nodes < 1 or not 1 <= args.jobs <= 16:
        p.error("Expected a positive node count and 1 to 16 jobs")
    make_labels(args)
