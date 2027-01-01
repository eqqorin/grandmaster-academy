"""Play both colors from unused opening roots, plus separate Stockfish replays."""
from argparse import Namespace
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

import chess.engine
from positions import HERE,board
from targets import STOCKFISH, digest, targets
from gauntlet import paired, summarize
sys.path.insert(0,str(HERE.parent / 'defensive_continuations'))
from confirm import normal
from replay import record, run, validate_search


def internal(prior,trial,sample):
    cfg = Namespace(binaries=[trial,prior],full_reference=False,limit=chess.engine.Limit(nodes=10000))
    starts = [(i,board(r)) for i,r in enumerate(json.loads((HERE/sample).read_text())) if i>=48]
    if len(starts)!=16:
        raise ValueError('Unexpected opening count')
    pgn,rows = [],[]
    with ThreadPoolExecutor(3) as pool:
        for (i,b),row in zip(starts,pool.map(lambda start: paired(cfg,start),starts),strict=True):
            rows.append(row)
            for g in row['games']:
                validate_search(dict(g,white=g['white'] ^ int(not b.turn)),len(g['moves'].split()))
                if any(n is None or n>10000 for n,d in g['search']):
                    raise ValueError('Unexpected node count')
                text = record(b,len(pgn)+1,'trial',g)
                pgn.append(text.replace('Stockfish 19','Crownforge default')
                           .replace('NodesPerMove "20000"','NodesPerMove "10000"'))
            print(i,[g['score'] for g in row['games']],flush=True)
    print(summarize(rows),flush=True)
    return pgn, dict(nodes=10000,engine_order=['trial','default'],rows=rows,summary=summarize(rows))


def training(prior,trial,sf):
    jobs = []
    for i,b,n,played,goal in targets():
        for name,path,expected in [('default',prior,played),('trial',trial,goal)]:
            jobs.append((len(jobs)+1,[i,b.ply()],b.copy(),n,name,path,sf,expected))
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(run,jobs))
    return [p for _,p,_ in results], dict(games=[g for g,_,_ in results],settings=results[0][2])


if __name__ == '__main__':
    mode = sys.argv[1]
    prior,trial,sf = [Path(p).resolve() for p in sys.argv[2:]]
    if digest(sf) != STOCKFISH or digest(prior)==digest(trial):
        raise ValueError('Unexpected binaries')
    if mode in ('internal','followup'):
        pgn,data = internal(prior,trial,'positions.json' if mode=='internal' else 'extra.json')
        paths = [trial,prior]
    elif mode in ('training','retry'):
        pgn,data = training(prior,trial,sf)
        paths = [prior,trial,sf]
    elif mode in ('normal','unseeded'):
        pgn,games,settings = normal(trial,sf)
        data = dict(games=games,settings=settings)
        paths = [trial,sf]
    else:
        raise ValueError('Unknown match')
    data['sha256'] = list(map(digest,paths))
    (HERE/(mode+'.json')).write_text(json.dumps(data,separators=(',',':'))+'\n')
    (HERE/(mode+'.pgn')).write_text('\n\n'.join(pgn)+'\n')
