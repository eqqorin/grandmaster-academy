"""Check tactical swings shared by both neural models against the default build."""
from argparse import ArgumentParser
from contextlib import ExitStack
import json
from pathlib import Path
from random import Random

import chess
import chess.engine

from gauntlet import configure, digest


def positions(source):
    records = json.loads(source.read_text())
    Random(317).shuffle(records)
    seen = set()
    for code, fen, line, _, theme in records:
        if theme == 'mateIn1' or fen in seen:
            continue
        seen.add(fen)
        yield code, chess.Board(fen), chess.Move.from_uci(line[0])


def choices(engines, board, nodes):
    moves = []
    for engine in engines:
        info = engine.analyse(board, chess.engine.Limit(nodes=nodes), game=object())
        move = info["pv"][0]
        if not board.is_legal(move) or info["nodes"] > nodes:
            raise ValueError("Unexpected tactical search")
        moves.append(move)
    return moves


def review(teacher, candidates, only=None):
    source = Path(__file__).resolve().parents[2] / "assets/problems.json"
    hashes = [digest(p) for p in candidates]
    sha = digest(teacher)
    if len(hashes) != 3 or len(set([sha] + hashes)) != 4:
        raise ValueError("Supply the reference and three distinct builds")
    rows = []
    with ExitStack() as stack:
        def launch(binary):
            return stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=90))
        ref = launch(teacher)
        settings = configure(ref, True)
        engines = [launch(p) for p in candidates]
        for engine in engines:
            configure(engine)
        for code, b, key in positions(source):
            if only is not None and code not in only:
                continue
            if not b.is_legal(key):
                raise ValueError("Invalid tactical key")
            moves = choices(engines, b, 10000)
            hit = [m == key for m in moves]
            if hit[1] != hit[2] or hit[0] == hit[1]:
                continue
            deeper = choices(engines, b, 120000)
            scores = {}
            for move in sorted(set(moves), key=chess.Move.uci):
                info = ref.analyse(b, chess.engine.Limit(nodes=200000), root_moves=[move], game=object())
                if info["pv"][0] != move:
                    raise ValueError("Unexpected forced move")
                score = info["score"].relative
                scores[b.san(move)] = {"mate": score.mate()} if score.is_mate() else {"cp": score.score()}
            rows.append(dict(code=code, key=b.san(key), plays=list(map(b.san, moves)),
                             deeper=list(map(b.san, deeper)), forced=scores))
    if only is not None and {r["code"] for r in rows} != only:
        raise ValueError("Some requested tactical swings failed to reproduce")
    return dict(teacher=sha, settings=settings, candidates=hashes, puzzles=digest(source),
                nodes=10000, deeper_nodes=120000, forced_nodes=200000, positions=rows)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("--teacher", type=Path, required=True)
    p.add_argument("--recheck", type=Path, help="Restrict replay to previously identified swings")
    p.add_argument("candidates", type=Path, nargs=3, metavar="UCI")
    args = p.parse_args()
    codes = {r["code"] for r in json.loads(args.recheck.read_text())["positions"]} if args.recheck else None
    print(json.dumps(review(args.teacher, args.candidates, codes), indent=2))
