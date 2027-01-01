"""Review early decisions from all sixteen timed games with the original history."""
from pathlib import Path
from contextlib import ExitStack
import chess.engine
import chess.pgn
import sys
import json
from verify import hashes, require, digest, here
from review import scan, analyze, configure


def diagnose(sf,cf,trial,game,raw):
    diagnosis = scan(sf,game)
    b = game.board()
    ply = diagnosis['selected']['ply']
    for m in game.mainline_moves():
        if b.ply()+1==ply:
            break
        b.push(m)
    require(not game.errors and b.fen()==diagnosis['fen'] and b.san(m)==diagnosis['selected']['played'])
    budget,depth = raw['search'][ply-17]
    require(budget>0 and depth>0)
    diagnosis.update(budget=budget,depth=depth)
    other = {}
    for key,engine,n in [('replay',cf,budget),('castle',trial,budget),('longer',cf,10*budget)]:
        r=analyze(engine,b,n)
        require(0<r['nodes']<=n)
        if r['san'] not in diagnosis['forced']:
            diagnosis['forced'][r['san']]=analyze(sf,b,600000,b.parse_uci(r['move']))
        r['gap']=diagnosis['forced'][diagnosis['free']['san']]['score']-diagnosis['forced'][r['san']]['score']
        other[key]=r
    require(other['replay']['san']==diagnosis['selected']['played'])
    diagnosis['retry']=other
    return diagnosis


def review_pair(task):
    index,paths=task
    with ExitStack() as group:
        engines=[]
        for label,path in zip(['reference','pawns','castle'],paths,strict=True):
            require(digest(path)==hashes[label])
            engines.append(group.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120)))
        require(configure(engines[0],True)==json.loads((here/'verified.json').read_text())['reference'])
        pairs=list(map(json.loads,(here/'pawns-external.jsonl').read_text().splitlines()))[1:-1]
        require(len(pairs)==8)
        with (here/'pawns-external.pgn').open() as src:
            for _ in range(index*2):
                chess.pgn.read_game(src)
            return [diagnose(*engines,chess.pgn.read_game(src),game) for game in pairs[index]['games']]


if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    paths=list(map(Path,sys.argv[1:]))
    with ProcessPoolExecutor(max_workers=3) as pool:
        rows=[r for pair in pool.map(review_pair,[(i,paths) for i in range(8)]) for r in pair]
    require(len(rows)==16)
    print(json.dumps(rows,indent=2))
