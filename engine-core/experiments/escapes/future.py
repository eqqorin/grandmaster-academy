"""Fresh development openings. Synthetic proposals, two fixed checks and no match results."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
from random import Random
import sys

import chess.engine
import chess.pgn
from keys import digest, load, require, HERE

sys.path.insert(0,str(HERE.parents[1]/'scripts'))
from gauntlet import BOOK, configure, suite
from research_openings import exclude, fingerprint, sample

PRIOR=[BOOK]+[HERE.parent/k/'development.pgn' for k in
              ('expansion','forks','threats','quiescence','races','continuation')]
SEED=913607
COUNT=256
WIDTH=4


def provenance():
    require(digest(HERE.parents[1]/'scripts/research_openings.py')==
            '5d24a09211c00b1dbc8586e08a0e1482ef996e96adb13058201158d9e7e24a1f')
    return {p.parent.name+'/'+p.name:digest(p) for p in PRIOR}


def endpoints(b):
    board=b.copy()
    require(board.ply()==16 and not board.is_check() and not board.is_game_over())
    end=fingerprint(board)
    for _ in range(8):
        board.pop()
    return {end,fingerprint(board)}


def propose(engine,index,prior):
    result=sample(engine,Random(SEED+index),prior)
    if result is None:
        return 'initial'
    board,score=result
    line=engine.analyse(board,chess.engine.Limit(nodes=96000),game=object())
    deeper=line['score'].white().score()
    if deeper is None or abs(deeper)>35:
        return 'second'
    require(line['nodes']>0 and line['depth']>0)
    return board,dict(attempt=index,initial=score,final=deeper,depth=line['depth'],
                      nodes=line['nodes'],pv=board.variation_san(line['pv'][:8]))


def make(dest,teacher):
    from contextlib import ExitStack
    info=load(HERE/'screen.json')
    require(digest(teacher)==info['engines'][2])
    options=load(HERE.parent/'lifts/verified.json')['reference']
    previously=provenance()
    used=exclude(PRIOR)
    accepted=[]
    rejected=Counter()
    dest.mkdir()
    pgn=dest/'development.pgn'
    with ExitStack() as stack,pgn.open('x') as f:
        engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(teacher.resolve()),timeout=100)) for _ in range(WIDTH)]
        for engine in engines:
            require(configure(engine,True)==options)
        with ThreadPoolExecutor(WIDTH) as pool:
            for start in range(1,COUNT*150+1,WIDTH):
                batch=[pool.submit(propose,e,start+i,used) for i,e in enumerate(engines)]
                # Complete the batch before mutating the shared set of excluded boards.
                results=[job.result() for job in batch]
                for item in results:
                    if isinstance(item,str):
                        rejected[item]+=1
                        continue
                    board,record=item
                    keys=endpoints(board)
                    if len(keys)!=2 or keys & used:
                        rejected['collision']+=1
                        continue
                    used.update(keys)
                    g=chess.pgn.Game.from_board(board)
                    g.headers.update(Event="Crownforge synthetic development openings",
                                     Round=str(len(accepted)+1),WhiteCP=str(record['final']),
                                     InitialCP=str(record['initial']),Seed=str(SEED),
                                     Attempt=str(record['attempt']),TeacherSHA256=info['engines'][2])
                    if accepted:
                        print(file=f)
                    print(g,file=f,flush=True)
                    accepted.append(record)
                    if len(accepted)%16==0:
                        print(len(accepted),record['attempt'],flush=True)
                    if len(accepted)==COUNT:
                        break
                if len(accepted)==COUNT:
                    break
    require(len(accepted)==COUNT)
    results=dict(seed=SEED,width=WIDTH,teacher=info['engines'][2],settings=options,
                 prior=previously,sha256=digest(pgn),rejected=dict(rejected),lines=accepted)
    with (dest/'book.json').open('x') as f:
        print(json.dumps(results,indent=2),file=f)


def audit(folder):
    pgn=folder/'development.pgn'
    info=load(folder/'book.json')
    require(info['settings']==load(HERE.parent/'lifts/verified.json')['reference'])
    require(info['teacher']==load(HERE/'screen.json')['engines'][2])
    require(info['sha256']==digest(pgn) and info['prior']==provenance())
    require(info['seed']==SEED and info['width']==WIDTH and len(info['lines'])==COUNT)
    used=exclude(PRIOR)
    last=0
    values=[]
    with pgn.open() as f:
        for (i,b),row in zip(suite(0,COUNT,pgn),info['lines'],strict=True):
            g=chess.pgn.read_game(f)
            require(g and not g.errors and g.board().fen()==chess.STARTING_FEN and
                    g.end().board().fen()==b.fen() and int(g.headers['Round'])==i+1 and
                    int(g.headers['Seed'])==SEED and int(g.headers['Attempt'])==row['attempt']>last and
                    g.headers['TeacherSHA256']==info['teacher'])
            last=row['attempt']
            require(int(g.headers['InitialCP'])==row['initial'] and abs(row['initial'])<=35)
            require(int(g.headers['WhiteCP'])==row['final'] and abs(row['final'])<=35)
            require(row['nodes']>0 and row['depth']>0 and row['pv'])
            replay=b.copy()
            moves=[replay.push_san(t.rsplit('...',1)[-1]) for t in row['pv'].split() if not t.endswith('.')]
            require(b.variation_san(moves)==row['pv'])
            keys=endpoints(b)
            require(len(keys)==2 and not (keys & used))
            used.update(keys)
            values.append(row['final'])
        require(chess.pgn.read_game(f) is None)
    require(sum(info['rejected'].values())+COUNT==last)
    return dict(openings=COUNT,attempts=last,hash=info['sha256'],minimum=min(values),maximum=max(values),
                mean=sum(values)/COUNT,distinct_footprints=COUNT*2)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--generate',type=Path)
    a=parser.parse_args()
    if a.generate:
        make(a.folder,a.generate)
    print(json.dumps(audit(a.folder),indent=2))
