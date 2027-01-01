"""Revisit every recorded Scandinavian offer and puzzle lost to the pawn trial."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess.engine
from run import HERE, analyze, configure, digest, result, STOCKFISH


def positions():
    for tag in ('../king_defense/repeat', 'duel', 'repeat'):
        report = json.loads((HERE / (tag + '.json')).read_text())
        for game, g in enumerate(report['games'], 1):
            moves = g['moves'].split()
            if g['white'] != 1 or moves[:4] != ['e2e4','d7d5','e4d5','c7c6']:
                continue
            b = chess.Board()
            for token in moves[:3]:
                b.push_uci(token)
            yield f'{tag} {game}', b, [g['search'][3][0]], None
    assets = json.loads((HERE.parents[2] / 'assets/problems.json').read_text())
    lost = json.loads((HERE / 'puzzles.json').read_text())['opening']['lost']
    for key in lost:
        _, fen, line, *_ = next(r for r in assets if r[0] == key)
        yield key, chess.Board(fen), [10000, 20000, 50000, 100000, 200000, 500000], line[0]


def run(paths):
    dev = json.loads((HERE / 'decisions.json').read_text())
    if list(map(digest, paths)) != dev['sha256'] or dev['sha256'][-1] != STOCKFISH:
        raise ValueError('Unexpected binaries')
    rows = []
    with ExitStack() as stack:
        a, c, ref = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p), timeout=120))
                     for p in paths]
        configure(a)
        configure(c)
        if configure(ref, True) != dev['settings']:
            raise ValueError('Unexpected settings')
        for key, b, budgets, expected in positions():
            sweep = [dict(nodes=n, default=result(a,b,n), trial=result(c,b,n)) for n in budgets]
            grades = {}
            if expected:
                if sweep[0]['default']['move'] != expected or sweep[0]['trial']['move'] == expected:
                    raise ValueError('Missing puzzle regression')
                for label in ('default', 'trial'):
                    move = b.parse_uci(sweep[0][label]['move'])
                    score, line = analyze(ref, b, 1000000, move)
                    grades[b.san(move)] = dict(cp=score, line=b.variation_san(line[:10]))
            else:
                if b.fen() != dev['decisions'][-1]['fen']:
                    raise ValueError('Wrong game')
                grades = dev['decisions'][-1]['reference']
                for label in ('default', 'trial'):
                    san = sweep[0][label]['san']
                    if san not in grades:
                        score, line = analyze(ref, b, 1000000, b.parse_san(san))
                        grades[san] = dict(cp=score, line=b.variation_san(line[:10]))
            rows.append(dict(source=key, fen=b.fen(), moves=' '.join(m.uci() for m in b.move_stack),
                             expected=expected, sweep=sweep, reference=grades))
            print(key, [(s['nodes'],s['default']['san'],s['trial']['san']) for s in sweep],
                  {k:v['cp'] for k,v in grades.items()}, flush=True)
    return dict(sha256=dev['sha256'], settings=dev['settings'], reference_nodes=1000000, rows=rows)


if __name__ == '__main__':
    data = run([Path(p).resolve() for p in sys.argv[1:]])
    (HERE / 'recheck.json').write_text(json.dumps(data, indent=2) + '\n')
