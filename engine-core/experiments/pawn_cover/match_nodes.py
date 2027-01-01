"""Same 89,792-node request for each engine. No opening moves in the first four games."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path
import sys
import chess.engine

from reference import HERE, root, digest, STOCKFISH, configure
from research import read, write
from sample import board
from gauntlet import play
from duel import record, validate_search


def game(job):
    number,source,start,side,label,path,ref,expected=job
    n=89792
    with ExitStack() as stack:
        a,c=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=180))
             for p in (path,ref)]
        configure(a)
        settings=configure(c,True)
        g=play([a,c],start,side,chess.engine.Limit(nodes=n))
    validate_search(dict(g,white=side ^ int(not start.turn)),len(g['search']))
    first=start.san(start.parse_uci(g['moves'].split()[0]))
    if expected and first!=expected:
        raise ValueError('First move mismatch')
    if any(not count or (count>n and (i+side+int(not start.turn))%2==0)
           for i,(count,d) in enumerate(g['search'])):
        raise ValueError('Node mismatch')
    pgn=record(start,number,label,g).replace('NodesPerMove "20000"',f'NodesPerMove "{n}"')
    if not source:
        pgn=pgn.replace('Crownforge decision replay','Crownforge from move one')
    print(number,source,side,label,first,g['score'],g['termination'],len(g['search']),flush=True)
    return dict(source=source,version=label,first=first,**g),pgn,settings


def match(paths):
    a,c,sf=paths
    hashes=list(map(digest,paths))
    if hashes[-1]!=STOCKFISH or hashes[:2]!=read('target')['sha256']:
        raise ValueError('Unexpected binaries')
    jobs=[]
    for i,(label,p) in enumerate([('default',a),('trial',c),('trial',c),('default',a)]):
        jobs.append((i+1,'',chess.Board(),i%2,label,p,sf,None))
    for source,b,steps in [('original',root(),read('target')['cases'][0]['steps'])]+[
            (str(i),board(r),s['steps']) for i,(r,s) in enumerate(zip(read('played'),read('observed')['records'],strict=True))
            if any(v['nodes']==89792 and v['default']['move']!=v['trial']['move'] for v in s['steps'])]:
        decision=next(v for v in steps if v['nodes']==89792)
        for label,p in [('default',a),('trial',c)]:
            jobs.append((len(jobs)+1,source,b,int(not b.turn),label,p,sf,decision[label]['san']))
    with ThreadPoolExecutor(2) as pool:
        rows=list(pool.map(game,jobs))
    if any(r[2]!=rows[0][2] for r in rows):
        raise ValueError('Reference settings changed')
    for label,values in [('nodes',rows[:4]),('continuations',rows[4:])]:
        write(label,dict(sha256=hashes,settings=values[0][2],nodes=89792,games=[v[0] for v in values]))
        (HERE/(label+'.pgn')).write_text('\n\n'.join(v[1] for v in values)+'\n')


if __name__=='__main__':
    match([Path(p).resolve() for p in sys.argv[1:]])
