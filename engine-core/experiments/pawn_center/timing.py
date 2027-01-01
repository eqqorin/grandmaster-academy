"""Repeat from the initial position without other local matches or builds running."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys
import chess.engine

from matches import HERE, STOCKFISH, digest, record, validate_search
from gauntlet import configure, play

MS = 250


def empty_turns(games):
    turns = []
    for number, game in enumerate(games, 1):
        b = chess.Board()
        for i, (move, (nodes, depth)) in enumerate(zip(game['moves'].split(), game['search'], strict=True)):
            if nodes == 0 or depth == 0:
                side = game['white'] ^ (i % 2)
                turns.append(dict(game=number, ply=i+1, player=['trial', 'reference'][side],
                    move=b.san(b.parse_uci(move)), legal=b.legal_moves.count(), nodes=nodes,
                    depth=depth, elapsed_ms=game['elapsed_ms'][side][i//2]))
            b.push_uci(move)
    return turns


if __name__ == '__main__':
    trial, ref = [Path(p).resolve() for p in sys.argv[1:]]
    hashes = list(map(digest, (trial, ref)))
    if hashes[-1] != STOCKFISH or hashes != json.loads((HERE/'unseeded.json').read_text())['sha256']:
        raise ValueError('Expected the same two engines')
    pgn, games = [], []
    for white in (0, 1):
        with ExitStack() as stack:
            a, b = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p), timeout=120))
                    for p in (trial, ref)]
            configure(a)
            settings = configure(b, True)
            start = chess.Board()
            g = play([a,b], start, white, chess.engine.Limit(time=MS/1000))
        validate_search(g, len(g['moves'].split()))
        games.append(g)
        pgn.append(record(start,white+1,'trial',g)
                   .replace('NodesPerMove "20000"',f'MillisecondsPerMove "{MS}"')
                   .replace('Crownforge decision replay','Crownforge from move one'))
        print(white, g['score'], g['termination'], len(g['search']), flush=True)
    empty = {tag:empty_turns(json.loads((HERE/(tag+'.json')).read_text())['games'])
             for tag in ('normal','unseeded')}
    empty['timing'] = empty_turns(games)
    print(empty,flush=True)
    data = dict(sha256=hashes, settings=settings, milliseconds_per_move=MS, zero_search=empty, games=games)
    (HERE/'timing.pgn').write_text('\n\n'.join(pgn)+'\n')
    (HERE/'timing.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
