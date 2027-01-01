"""Recheck every estimated loss of at least three pawns with the same game history."""
import json,sys,chess.pgn
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from losses import start, worker, require, here, digest, hashes, analyze


def review(row):
    match=row['match']
    with (here/(match+'.pgn')).open() as stream:
        for game in iter(lambda:chess.pgn.read_game(stream),None):
            if game.headers['Round']==str(row['round']) and game.headers[row['side'].title()].startswith('gma-engine-'):
                break
        else:
            raise ValueError('No game')
    b=game.board()
    for m in game.mainline_moves():
        if b.ply()+1==row['selected']['ply']:
            break
        b.push(m)
    require(b.fen()==row['fen'] and b.san(m)==row['selected']['played'])
    deep=analyze(worker.sf,b,2000000)
    choices=row['choices']+[analyze(worker.direct,b,10*row['budget'])]
    options={b.parse_uci(s['move']) for s in [row['free'],deep,*choices]}
    forced={b.san(v):analyze(worker.sf,b,2000000,v) for v in sorted(options,key=lambda v:v.uci())}
    return dict(round=row['round'],side=row['side'],ply=row['selected']['ply'],fen=b.fen(),
                choices=choices,reference=deep,forced=forced,
                delta=forced[deep['san']]['score']-forced[b.san(m)]['score'])


if __name__=='__main__':
    paths=list(map(Path,sys.argv[1:]))
    require(list(map(digest,paths))==[hashes['reference'],hashes['direct']])
    settings=json.loads((here/'verified.json').read_text())['reference']
    rows=[s for s in json.loads((here/'losses.json').read_text()) if s['gap']>=300]
    with ExitStack() as stack, ThreadPoolExecutor(max_workers=3,initializer=start,
            initargs=(stack,paths,settings)) as pool:
        print(json.dumps(list(pool.map(review,rows)),indent=2))
