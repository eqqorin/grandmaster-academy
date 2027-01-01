"""Compare three builds on exactly the same histories and budget."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from positions import HERE, previous, history, sources, applies, key
from games import digest, STOCKFISH
from audit import signature, analyze, configure


def capture(engine, board):
    m, score, count, depth, line = signature(engine, board, NODES)
    return dict(move=m.uci(), san=board.san(m), score=str(score.relative), nodes=count,
                depth=depth, pv=' '.join(m.uci() for m in line))


def screen(paths):
    old = previous()
    fresh = json.loads((HERE / 'positions.json').read_text())
    rows = []
    seen = set()
    hashes = list(map(digest, paths))
    if hashes[3] != STOCKFISH or len(set(hashes)) != 4:
        raise ValueError('Unexpected engine')
    with ExitStack() as stack:
        a, b, c, sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120))
                       for p in paths]
        settings = configure(sf, True)
        for i, raw in enumerate(old+fresh):
            board = history(raw, 'moves')
            if key(board) in seen or board.ply() != raw['ply']:
                raise ValueError('Bad history')
            seen.add(key(board))
            checking = sorted(map(chess.square_name, sources(board)))
            multiple = len(checking) > 1
            if i >= len(old) and (not multiple or not applies(board)):
                raise ValueError('Missing competing check')
            default, before, guarded = [capture(e, board) for e in (a,b,c)]
            if i < len(old) and (raw['prior']['move'] != default['move'] or raw['trial']['move'] != before['move']):
                raise ValueError(f'Archive mismatch at {i}')
            if guarded != (default if multiple else before):
                raise ValueError(f'Isolation failure at {i}')
            reference = {}
            if guarded['move'] != before['move']:
                for version, info in [('before', before), ('guarded', guarded)]:
                    value, line = analyze(sf, board, 500000, board.parse_uci(info['move']))
                    reference[version] = dict(cp=value, line=board.variation_san(line[:8]))
            rows.append(dict(index=i, checking=checking, default=default, before=before, guarded=guarded, reference=reference))
    return dict(sha256=hashes, nodes=NODES, reference_nodes=500000, settings=settings, archived=len(old), rows=rows)


NODES = 20000
if __name__ == '__main__':
    report = screen(list(map(Path,sys.argv[1:])))
    (HERE / 'checks.json').write_text(json.dumps(report, separators=(',',':'))+'\n')
    for r in report['rows']:
        if r['reference']:
            print(r['index'],r['before']['san'],r['guarded']['san'],[v['cp'] for v in r['reference'].values()])
