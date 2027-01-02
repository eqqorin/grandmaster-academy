"""Check side effects of the central king penalty at two independent node budgets."""
import argparse
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess
import chess.engine

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from gauntlet import configure, digest


def compare(binaries, limit):
    puzzles = Path(__file__).resolve().parents[3] / 'assets/problems.json'
    seen = set()
    totals = [0, 0]
    delta = []
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                   for p in binaries]
        for e in engines:
            configure(e)
        for key, fen, line, _, theme in json.loads(puzzles.read_text()):
            if theme == 'mateIn1' or fen in seen:
                continue
            seen.add(fen)
            b = chess.Board(fen)
            answer = b.parse_uci(line[0])
            picks = []
            for i, engine in enumerate(engines):
                info = engine.analyse(b, chess.engine.Limit(nodes=limit), game=object())
                b.variation_san(info['pv'])
                guess = info['pv'][0]
                if not 0 < info['nodes'] <= limit or not b.is_legal(guess):
                    raise ValueError("Invalid search")
                picks.append(b.san(guess))
                totals[i] += guess == answer
            if picks[0] != picks[1] and b.san(answer) in picks:
                delta.append(dict(id=key, fen=fen, answer=b.san(answer), chosen=picks))
    if len(seen) != 1279:
        raise ValueError("Changed test suite")
    return dict(nodes=limit, checks=len(seen), scores=totals, changes=delta,
                engines=[digest(p) for p in binaries], puzzles=digest(puzzles))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('binaries', type=Path, nargs=2)
    p.add_argument('--nodes', type=int, required=True)
    a = p.parse_args()
    print(json.dumps(compare(a.binaries, a.nodes), indent=2))
