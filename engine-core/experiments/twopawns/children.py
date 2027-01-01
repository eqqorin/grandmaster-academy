"""Test if the website can see its own mistakes once a given move is on the board."""
from concurrent.futures import ProcessPoolExecutor
from contextlib import ExitStack
from pathlib import Path
import sys
import json
import chess.engine
import chess.pgn
from verify import hashes, require, digest, here
from review import analyze, configure


def inspect(task):
    index,row,binaries=task
    with (here/'pawns-external.pgn').open() as src:
        for _ in range(index+1):
            game=chess.pgn.read_game(src)
        b=game.board()
        for move in game.mainline_moves():
            if b.ply()+1==row['selected']['ply']:
                break
            b.push(move)
        require(not game.errors and b.fen()==row['fen'] and b.san(move)==row['selected']['played'])
    with ExitStack() as group:
        cf,sf=[group.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120))
               for path in binaries]
        require(configure(sf,True)==json.loads((here/'verified.json').read_text())['reference'])
        n=row['budget']
        alternatives=[move,b.parse_uci(row['free']['move'])]
        require(move!=alternatives[1])
        forced=[analyze(sf,b,2000000,m) for m in alternatives]
        tests=[]
        for multiple in (1,10):
            limit=n*multiple
            played=analyze(cf,b,limit)
            require(played['move']==move.uci())
            replies=[]
            for mv in alternatives:
                b.push(mv)
                replies.append(analyze(cf,b,limit))
                b.pop()
            require(all(0<search['nodes']<=limit for search in replies))
            tests.append(dict(nodes=limit,parent=played,replies=replies,
                              estimated_gain=replies[0]['score']-replies[1]['score']))
        return dict(round=row['round'],side=row['side'],fen=row['fen'],
                    forced=forced,reference_gain=forced[1]['score']-forced[0]['score'],tests=tests)


if __name__=='__main__':
    paths=list(map(Path,sys.argv[1:]))
    require(list(map(digest,paths))==[hashes['pawns'],hashes['reference']])
    cases=json.loads((here/'diagnosis.json').read_text())
    tasks=[(i,r,paths) for i,r in enumerate(cases) if r['retry']['longer']['gap']>=100]
    with ProcessPoolExecutor(max_workers=3) as pool:
        print(json.dumps(list(pool.map(inspect,tasks)),indent=2))
