"""Re-examine the largest positive screen in each match after selection."""
import json
import sys
from pathlib import Path

import chess.engine
import chess.pgn

from review import ROOT, configure, digest, search


def run(directory, tag, reference):
    report = json.loads((directory / f'{tag}-review.json').read_text())
    pgn = (ROOT.parent/'passers' if tag == 'passers' else directory) / report['match']
    if digest(pgn) != report['pgn'] or digest(reference) != report['reference']:
        raise ValueError('Unexpected game or reference')
    peak, = [r for r in report['cases'] if r['source'].startswith('peak')]
    with pgn.open() as src:
        while game := chess.pgn.read_game(src):
            if game.headers['Round'] == peak['round'] and not game.errors:
                b = game.board()
                moves = list(game.mainline_moves())
                for m in moves[:peak['ply']-1]:
                    b.push(m)
                if b.fen() == peak['fen'] and b.san(moves[peak['ply']-1]) == peak['played']:
                    break
        else:
            raise ValueError('Position missing')
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()), timeout=90) as ref:
        settings = configure(ref, True)
        best = search(ref, b, 2000000)
        moves = dict.fromkeys([peak['played'], peak['suggested'], peak['full']['choice'], best['choice']])
        forced = {move: search(ref, b, 2000000, move) for move in moves}
    return dict(binary=digest(reference), settings=settings, pgn=digest(pgn), fen=b.fen(), played=peak['played'],
                suggested=peak['suggested'], best=best, forced=forced)


if __name__ == '__main__':
    print(json.dumps(run(Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])), indent=2))
