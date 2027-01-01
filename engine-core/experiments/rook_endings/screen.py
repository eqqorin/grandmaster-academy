"""Check the development diagrams and all rook-only puzzles at fixed node budgets."""
import argparse
import json
from pathlib import Path

import chess
import chess.engine

CORE = Path(__file__).resolve().parents[2]
CASES = json.loads((CORE / 'experiments/bitboards/recheck.json').read_text())['changed_hits']
TARGETS = {r['puzzle']: r for r in CASES}


def puzzles():
    seen = set()
    for key, fen, line, _, theme in json.loads((CORE.parent / 'assets/problems.json').read_text()):
        if theme == 'mateIn1' or fen in seen:
            continue
        seen.add(fen)
        board = chess.Board(fen)
        if not board.rooks or board.knights | board.bishops | board.queens:
            continue
        if key in TARGETS and (TARGETS[key]['fen'], TARGETS[key]['target']) != (fen, line[0]):
            raise ValueError('Changed diagram')
        yield key, board, board.parse_uci(line[0])


def measure(binary, diagrams, budgets):
    report = {}
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve())) as engine:
        for nodes in budgets:
            misses, details = [], {}
            for key, board, target in diagrams:
                reply = engine.play(board, chess.engine.Limit(nodes=nodes), game=object(),
                                    info=chess.engine.INFO_ALL)
                if reply.move not in board.legal_moves or reply.info['nodes'] > nodes:
                    raise ValueError('Bad search', key, reply)
                pv = reply.info['pv']
                if pv[0] != reply.move:
                    raise ValueError('Mismatched PV')
                line = board.variation_san(pv)
                if reply.move != target:
                    misses.append(key)
                if key in TARGETS:
                    details[key] = dict(expected=board.san(target), played=board.san(reply.move),
                                        depth=reply.info['depth'], score=str(reply.info['score'].relative),
                                        pv=line)
            if set(details) != TARGETS.keys():
                raise ValueError('Missing development position')
            report[nodes] = dict(hits=len(diagrams)-len(misses), count=len(diagrams),
                                 missed=misses, diagrams=details)
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path)
    parser.add_argument('--focus', action='store_true')
    parser.add_argument('--nodes', type=int, nargs='+', default=[10000, 20000])
    args = parser.parse_args()
    subset = [r for r in puzzles() if not args.focus or r[0] in TARGETS]
    print(json.dumps(measure(args.binary, subset, args.nodes), indent=2))
