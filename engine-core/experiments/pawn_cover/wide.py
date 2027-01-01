"""Compare every other defended double push in the archive at equal work."""
from collections import Counter
from contextlib import ExitStack
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import sys
import chess.engine
from sample import group, board, key
from research import read, write, configure, digest, result, grade, STOCKFISH


def scan(pool, paths, jobs, name="wide"):
    excluded={key(chess.Board(r['fen'])) for f in ('positions','played') for r in read(f)}
    cases=[]
    for r in pool:
        if 'A' not in r['features']:
            continue
        b=chess.Board(r['fen'])
        k=group(b)
        if k and key(b) not in excluded:
            cases.append(dict(r,group=k))
    print(len(cases),'eligible',flush=True)
    def worker(offset):
        output=[]
        with ExitStack() as stack:
            engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120))
                     for p in paths]
            for e in engines:
                configure(e)
            for i in range(offset,len(cases),jobs):
                r=cases[i]
                b=board(r)
                v,w = [result(e,b,10000) for e in engines]
                output.append(dict(index=i,default=v,trial=w))
                if offset==0 and i%(jobs*100)==0:
                    print('through',i,flush=True)
        return output
    with ThreadPoolExecutor(jobs) as pool:
        rows=sorted((r for part in pool.map(worker,range(jobs)) for r in part),key=lambda r:r['index'])
    counts={k:Counter() for k in sorted(set(r['group'] for r in cases))}
    keep=[]
    manifest=hashlib.sha256()
    for i,(r,s) in enumerate(zip(cases,rows,strict=True)):
        if i!=s['index']:
            raise ValueError('Missing sample')
        manifest.update((json.dumps([r,s],sort_keys=True)+'\n').encode())
        c=counts[r['group']]
        v,w=s['default'],s['trial']
        changed=v['move']!=w['move']
        c.update(total=1,signature=int(v!=w),move=int(changed),
                 pushes_before=int(v['move']==r['move']),pushes_after=int(w['move']==r['move']),
                 depth_before=v['depth'],depth_after=w['depth'])
        if changed or r['move'] in (v['move'],w['move']):
            keep.append(dict(source=r,**s))
    print(sum(v['move'] for v in counts.values()),'changed',len(keep),'retained',flush=True)
    write(name,dict(sha256=list(map(digest,paths)),nodes=10000,counts=counts,
                      full_sha256=manifest.hexdigest(),records=keep))


def assess(binary):
    if digest(binary)!=STOCKFISH:
        raise ValueError('Reference changed')
    report=read('wide')
    choices=[r for r in report['records'] if r['default']['move']!=r['trial']['move']]
    def evaluate(part):
        out=[]
        with chess.engine.SimpleEngine.popen_uci(str(binary),timeout=120) as sf:
            configure(sf,True)
            for r in part:
                b=board(r['source'])
                ref=grade(sf,b,r,300000)
                row=dict(index=r['index'],reference=ref)
                if abs(ref['delta'])>=50 or r['source']['move'] in (r['default']['move'],r['trial']['move']):
                    row['deeper']=grade(sf,b,r,1000000)
                print(r['index'],ref['delta'],row.get('deeper',{}).get('delta'),flush=True)
                out.append(row)
        return out
    with ThreadPoolExecutor(2) as pool:
        grades=sorted((v for part in pool.map(evaluate,[choices[::2],choices[1::2]]) for v in part),
                      key=lambda r:r['index'])
    write('wide_grades',dict(sha256=report['sha256']+[STOCKFISH],nodes=300000,recheck=1000000,records=grades))


if __name__=='__main__':
    if sys.argv[1]=='grade':
        assess(Path(sys.argv[2]).resolve())
    else:
        scan(json.loads(Path(sys.argv[1]).read_text()),[Path(x).resolve() for x in sys.argv[2:4]],int(sys.argv[4]),
             sys.argv[5] if len(sys.argv)>5 else 'wide')
