"""Track round 102 along two previously recorded lines and the alternative defense."""
import json
import sys
from pathlib import Path

import chess.engine
import chess.pgn

from diagnostic import EARLIER, configure, digest, search


def probe(default, reference):
    archive = EARLIER / 'horizon-external.pgn'
    inputs = json.loads((EARLIER / 'depth.json').read_text())
    if [digest(p) for p in (default, reference, archive)] != [inputs['builds'][0], inputs['teacher'], inputs['pgn']]:
        raise ValueError('Unexpected builds or game')
    case, = [r for r in inputs['cases'] if r['round'] == '102' and r['ply'] == 30]
    with archive.open() as stream:
        while game := chess.pgn.read_game(stream):
            if game.headers['Round'] == '102' and game.headers['Black'].startswith('gma-engine-'):
                break
        if not game or game.errors:
            raise ValueError('Missing game')
        root = game.board()
        for m in list(game.mainline_moves())[:29]:
            root.push(m)
        if root.fen() != case['fen']:
            raise ValueError('Different position')
    lines = {
        'control': case['comparisons'][-1][0]['pv'],
        'reference': case['forced']['Nh4']['pv'],
        'defense': case['forced']['Be6']['pv']
    }
    seen = {}
    with (chess.engine.SimpleEngine.popen_uci(str(default.resolve()), timeout=90) as base,
          chess.engine.SimpleEngine.popen_uci(str(reference.resolve()), timeout=90) as judge):
        configure(base)
        if configure(judge, True) != json.loads((EARLIER/'verified.json').read_text())['reference']:
            raise ValueError('Different settings')
        for name, pv in lines.items():
            b = root.copy()
            for token in pv.split():
                if token.endswith('.'):
                    continue
                token = token.split('...')[-1]
                b.push_san(token)
                if b.fen() not in seen:
                    if b.is_game_over():
                        raise ValueError('Unexpected terminal position')
                    values = [search(e, b, 960000) for e in (base, judge)]
                    scores = [r['score'] if b.turn == chess.BLACK else -r['score'] for r in values]
                    seen[b.fen()] = dict(ply=b.ply(), fen=b.fen(), branches=[], black_cp=scores, searches=values)
                    print(name, b.ply(), token, scores, [r['choice'] for r in values], file=sys.stderr, flush=True)
                seen[b.fen()]['branches'].append(name)
    if len(seen) != 14:
        raise ValueError('Unexpected line lengths')
    return dict(inputs=digest(EARLIER/'depth.json'), control=digest(default), judge=digest(reference),
                pgn=digest(archive), lines=lines, positions=list(seen.values()))


if __name__ == '__main__':
    print(json.dumps(probe(*map(Path, sys.argv[1:])), indent=2))
