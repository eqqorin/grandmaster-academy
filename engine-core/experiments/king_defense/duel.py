"""Play from the initial position with no book prefix. Alternate builds and colors."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys
import chess.engine

from short_clock import HERE, configure, digest
from gauntlet import play
sys.path.insert(0,str(HERE.parent / 'pawn_center'))
from matches import STOCKFISH, record, validate_search

def run(default, trial, ref, repeat=False, *, folder=HERE):
    ms = 150 if repeat else 250
    name = 'repeat' if repeat else 'duel'
    hashes=list(map(digest,(default,trial,ref)))
    if hashes[2]!=STOCKFISH or len(set(hashes))!=3:
        raise ValueError('Unexpected engine')
    pgn,games=[],[]
    for label,binary,white in [('default',default,0),('trial',trial,1),
                                ('trial',trial,0),('default',default,1)]:
        with ExitStack() as stack:
            a,b=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120))
                 for p in (binary,ref)]
            configure(a)
            settings=configure(b,True)
            start=chess.Board()
            g=play([a,b],start,white,chess.engine.Limit(time=ms/1000))
        validate_search(g,len(g['moves'].split()))
        g['version']=label
        games.append(g)
        pgn.append(record(start,len(games),label,g)
                   .replace('NodesPerMove "20000"',f'MillisecondsPerMove "{ms}"')
                   .replace('Crownforge decision replay','Crownforge from move one'))
        print(label,white,g['score'],g['termination'],len(g['search']),
              sum(not n or not d for n,d in g['search']),flush=True)
    (folder/(name+'.pgn')).write_text('\n\n'.join(pgn)+'\n')
    data=dict(sha256=hashes,settings=settings,milliseconds_per_move=ms,games=games)
    (folder/(name+'.json')).write_text(json.dumps(data,separators=(',',':'))+'\n')


if __name__=='__main__':
    repeat = sys.argv[1] == '--repeat'
    paths = sys.argv[2:] if repeat else sys.argv[1:]
    run(*(Path(p).resolve() for p in paths),repeat=repeat)
