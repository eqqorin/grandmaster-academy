"""Replay every turn without a completed iteration against a normal search."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess.engine
from run import HERE, analyze, configure, digest, result, STOCKFISH


def audit(paths):
    hashes = list(map(digest, paths))
    if hashes[-1] != STOCKFISH:
        raise ValueError('Wrong reference')
    records = []
    with ExitStack() as stack:
        a, c, sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p), timeout=120))
                    for p in paths]
        configure(a)
        configure(c)
        settings = configure(sf, True)
        for tag in ('duel', 'repeat'):
            report = json.loads((HERE / (tag + '.json')).read_text())
            if hashes != report['sha256'] or settings != report['settings']:
                raise ValueError('Wrong engines')
            for index, g in enumerate(report['games'], 1):
                b = chess.Board()
                for i, (token, (n, depth)) in enumerate(zip(g['moves'].split(), g['search'], strict=True)):
                    if g['white'] == i % 2 and depth == 0:
                        engine = a if g['version'] == 'default' else c
                        fallback = result(engine, b, 1)
                        normal = result(engine, b, 100000)
                        if n == 0 and token != fallback['move']:
                            raise ValueError('Unexpected emergency move')
                        _, pv = analyze(sf, b, 300000)
                        grades = {}
                        for t in dict.fromkeys([token, fallback['move'], normal['move'], pv[0].uci()]):
                            m = b.parse_uci(t)
                            cp, line = analyze(sf, b, 300000, m)
                            grades[b.san(m)] = dict(cp=cp, line=b.variation_san(line[:10]))
                        row = dict(match=tag, game=index, ply=i+1, nodes=n, fen=b.fen(),
                                   elapsed_ms=g['elapsed_ms'][0][i//2], played=b.san(b.parse_uci(token)),
                                   moves=' '.join(m.uci() for m in b.move_stack), version=g['version'],
                                   emergency=fallback, normal=normal, best=b.san(pv[0]), reference=grades)
                        records.append(row)
                        print(row['game'], row['ply'], n, row['played'], normal['san'], row['best'],
                              {s:v['cp'] for s,v in grades.items()}, flush=True)
                    b.push_uci(token)
    return dict(sha256=hashes, settings=settings, reference_nodes=300000, records=records)


if __name__ == '__main__':
    data = audit([Path(p).resolve() for p in sys.argv[1:]])
    (HERE / 'clock.json').write_text(json.dumps(data, indent=2) + '\n')
