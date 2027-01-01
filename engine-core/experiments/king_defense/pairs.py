"""Play the 16 withheld positions in both colors at 10,000 nodes each."""
from argparse import Namespace
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys
import chess.engine
from selection import HERE, board
from gauntlet import digest, paired, summarize
from duel import record, validate_search


def match(default,trial,*,folder=HERE,build_board=board):
    paths=[trial,default]
    cfg=Namespace(binaries=paths,full_reference=False,limit=chess.engine.Limit(nodes=10000))
    roots=[(i,build_board(r)) for i,r in enumerate(json.loads((folder/'positions.json').read_text())) if i>=48]
    if len(roots)!=16 or digest(default)==digest(trial):
        raise ValueError('Invalid match')
    pgn,rows=[],[]
    with ThreadPoolExecutor(2) as pool:
        for (i,b),row in zip(roots,pool.map(lambda start:paired(cfg,start),roots),strict=True):
            rows.append(row)
            for g in row['games']:
                validate_search(dict(g,white=g['white'] ^ int(not b.turn)),len(g['moves'].split()))
                if any(not n or n>10000 for n,d in g['search']):
                    raise ValueError('Unexpected node count')
                text=record(b,len(pgn)+1,'trial',g)
                pgn.append(text.replace('Stockfish 19','Crownforge default')
                           .replace('NodesPerMove "20000"','NodesPerMove "10000"'))
            print(i,[g['score'] for g in row['games']],flush=True)
    summary=summarize(rows)
    print(summary,flush=True)
    data=dict(sha256=list(map(digest,paths)),nodes=10000,engine_order=['trial','default'],
              rows=rows,summary=summary)
    (folder/'pairs.pgn').write_text('\n\n'.join(pgn)+'\n')
    (folder/'pairs.json').write_text(json.dumps(data,separators=(',',':'))+'\n')


if __name__=='__main__':
    match(*(Path(p).resolve() for p in sys.argv[1:]))
