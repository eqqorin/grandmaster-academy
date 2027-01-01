"""Check the revised build's two new games from move one and the largest opening regression."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys

import chess.engine
from positions import HERE, applies, board
from targets import STOCKFISH, analyze, configure, digest, result
from diagnose import locate, position


def review(default, trial, ref):
    matches = json.loads((HERE / 'unseeded.json').read_text())
    extra = json.loads((HERE / 'extra-review.json').read_text())
    hashes = list(map(digest, (default, trial, ref)))
    if hashes != extra['sha256'] or hashes[1:] != matches['sha256'] or hashes[-1] != STOCKFISH:
        raise ValueError('Unexpected binaries')
    rows = []
    for i, game in enumerate(matches['games'], 1):
        moves = game['moves'].split()
        checks = locate(ref, (i, [], moves, game['white'] == 0))['checks']
        for entry in checks:
            index = entry['ply'] - 1
            b = position(moves[:index])
            if b.fen() != entry['fen'] or b.san(b.parse_uci(moves[index])) != entry['played']:
                raise ValueError('Lost game history')
            rows.append((f'game {i}', b, game['search'][index][0], entry['played'], entry['best']))
    worst = min((r for r in extra['records'] if 'deeper' in r), key=lambda r: r['deeper']['delta'])
    row = json.loads((HERE / 'extra.json').read_text())[worst['index']]
    rows.append((f"opening {worst['index']}", board(row), extra['nodes'],
                 worst['trial']['san'], worst['default']['san']))
    report = dict(sha256=hashes, reference_nodes=1_000_000, decisions=[])
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=120))
                   for p in (default, trial, ref)]
        for e in engines[:2]:
            configure(e)
        report['settings'] = configure(engines[2], True)
        for name, b, n, played, alternative in rows:
            probes = {}
            for label, e in zip(('default', 'trial'), engines):
                probes[label] = result(e, b, n)
            if probes['trial']['san'] != played:
                raise ValueError('Could not reproduce the recorded decision')
            sweep = []
            for budget in sorted({n, 10000, 20000, 50000, 100000, 200000, 500000}):
                sample = dict(nodes=budget)
                for label, e in zip(('default', 'trial'), engines):
                    sample[label] = probes[label] if budget == n else result(e, b, budget)
                sweep.append(sample)
            names = dict.fromkeys([played, alternative, probes['default']['san'], probes['trial']['san']])
            before, line = analyze(engines[2], b, report['reference_nodes'])
            best = b.san(line[0])
            names[best] = None
            for san in names:
                cp, pv = analyze(engines[2], b, report['reference_nodes'], b.parse_san(san))
                names[san] = dict(cp=cp, line=b.variation_san(pv[:12]))
            print(name, b.ply()+1, applies(b), played, best, {k:v['cp'] for k,v in names.items()},flush=True)
            report['decisions'].append(dict(source=name, fen=b.fen(), ply=b.ply()+1,
                moves=' '.join(m.uci() for m in b.move_stack), active=applies(b),
                budget=n, played=played, sweep=sweep, best=best, unrestricted_cp=before, forced=names))
    return report


if __name__ == '__main__':
    data = review(*map(Path, sys.argv[1:]))
    (HERE / 'losses.json').write_text(json.dumps(data, indent=2)+'\n')
