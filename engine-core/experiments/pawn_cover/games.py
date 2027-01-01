"""Play the last 32 histories with reversed colors. Also test from move one."""
from argparse import Namespace
from concurrent.futures import ThreadPoolExecutor
import sys
from pathlib import Path
import json
import chess.engine
from sample import HERE, board
from reference import digest, STOCKFISH
from gauntlet import paired, summarize
from duel import record, validate_search
import duel


def play(control, trial, nodes=10000):
    binaries=[trial,control]
    cfg=Namespace(binaries=binaries, full_reference=False, limit=chess.engine.Limit(nodes=nodes))
    starts=[(i,board(r)) for i,r in enumerate(json.loads((HERE/'positions.json').read_text())) if i>=192]
    if len(starts)!=32 or digest(control)==digest(trial):
        raise ValueError('Invalid samples')
    rows,pgn=[],[]
    with ThreadPoolExecutor(2) as pool:
        for (i,b),row in zip(starts,pool.map(lambda start: paired(cfg,start),starts),strict=True):
            rows.append(row)
            for g in row['games']:
                validate_search(dict(g,white=g['white'] ^ int(not b.turn)),len(g['moves'].split()))
                if any(not n or n>nodes for n,d in g['search']):
                    raise ValueError('Node limit exceeded')
                text=record(b,len(pgn)+1,'trial',g)
                pgn.append(text.replace('Stockfish 19','Crownforge default')
                           .replace('NodesPerMove "20000"',f'NodesPerMove "{nodes}"'))
            print(i,[g['score'] for g in row['games']],flush=True)
    summary=summarize(rows)
    print(summary,flush=True)
    data=dict(sha256=list(map(digest,binaries)),nodes=nodes,engine_order=['trial','default'],
              rows=rows,summary=summary)
    (HERE/'pairs.pgn').write_text('\n\n'.join(pgn)+'\n')
    (HERE/'pairs.json').write_text(json.dumps(data,separators=(',',':'))+'\n')


if __name__=='__main__':
    paths=[Path(p).resolve() for p in sys.argv[2:]]
    if sys.argv[1]=='pairs':
        play(*paths)
    elif digest(paths[2]) == STOCKFISH and sys.argv[1] in ('repeat','duel'):
        duel.run(*paths,repeat=sys.argv[1]=='repeat',folder=HERE)
    else:
        raise ValueError('Invalid match')
