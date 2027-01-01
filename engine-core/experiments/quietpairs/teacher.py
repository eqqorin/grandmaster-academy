"""Reusable full-strength, fixed-node teacher for internal positions only."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from collections import Counter
from functools import partial
import json,sys
import chess.engine
from examples import require,load,digest,HERE,OLD,ROOT,quiet
sys.path.insert(0,str(ROOT.parent/'scripts'))
from gauntlet import configure

NODES=2600
PARTS=6


def boards(row):
    origin=chess.Board(row[2])
    require(origin.is_valid() and not origin.is_check() and row[3]!=row[4])
    for token in row[3:]:
        m=origin.parse_uci(token)
        require(quiet(origin,m))
        b=origin.copy()
        b.push(m)
        require(not b.is_check() and not b.is_game_over())
        yield b


def data(work):
    q=work/'decisions.jsonl'
    meta=load(HERE/'sampling.json')
    require(digest(q)==meta['sha256'])
    rows=list(map(json.loads,q.read_text().splitlines()))
    require(len(rows)==meta['decisions'])
    return rows,meta['sha256']


def label(sf,b):
    r=sf.analyse(b,chess.engine.Limit(nodes=NODES),game=object())
    score=r['score'].relative.score()
    require(r['nodes']>0 and r['pv'] and b.is_legal(r['pv'][0]))
    if r['nodes']<NODES:
        require(score is None)
        child=b.copy()
        for move in r['pv']:
            require(child.is_legal(move))
            child.push(move)
        require(child.is_checkmate())
    return [score,r['pv'][0].uci(),r['nodes']]


def shard(work,reference,rows,identity,part):
    target=work/f'scores-{part}.jsonl'
    n=0
    if target.exists():
        for line in target.read_text().splitlines():
            i,k,a,b=json.loads(line)
            require(k==identity and i==n*PARTS+part and len(a)==len(b)==3)
            n+=1
    expected=load(OLD/'verified.json')
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()),timeout=120) as sf, target.open('a') as out:
        require(configure(sf,True)==expected['reference'])
        sf.configure({'Hash':1})
        for i in range(n*PARTS+part,len(rows),PARTS):
            answers=[label(sf,b) for b in boards(rows[i])]
            print(json.dumps([i,identity,*answers],separators=(',',':')),file=out,flush=True)
            if i%1500==0:
                print(i,'/',len(rows),file=sys.stderr,flush=True)
    return digest(target)


def scan(work,reference):
    require(digest(reference)==load(OLD/'verified.json')['sha256'])
    rows,identity=data(work)
    with ThreadPoolExecutor(max_workers=PARTS) as workers:
        return list(workers.map(partial(shard,work,reference,rows,identity),range(PARTS)))


def read(work):
    rows,identity=data(work)
    found=[None]*len(rows)
    for j in range(PARTS):
        for ix,line in enumerate((work/f'scores-{j}.jsonl').read_text().splitlines()):
            i,k,a,b=json.loads(line)
            require(i==ix*PARTS+j and k==identity and found[i] is None)
            found[i]=(a,b)
    require(None not in found)
    for i,(row,items) in enumerate(zip(rows,found,strict=True)):
        info=list(boards(row))
        reason=[]
        for b,(value,m,n) in zip(info,items,strict=True):
            require(n>0 and (value is None or n>=NODES))
            if value is None or abs(value)>800:
                reason.append('outside')
            elif not quiet(b,b.parse_uci(m)):
                reason.append('noisy')
            b.parse_uci(m)
        yield i,row,info,items,reason


def keep(work):
    counts=Counter()
    splits=Counter()
    groups={}
    nodes=0
    with (work/'kept.jsonl').open('x') as out:
        for i,row,boards_,scores,reason in read(work):
            nodes+=sum(s[2] for s in scores)
            if reason:
                counts['outside' if 'outside' in reason else 'noisy']+=1
                continue
            role,group=row[:2]
            require(groups.setdefault(group,role)==role)
            splits[role]+=1
            print(json.dumps([i,role,group,[b.fen() for b in boards_],[s[0]-15 for s in scores]]),file=out)
    require(sum(counts.values())+sum(splits.values())==load(HERE/'sampling.json')['decisions'])
    return dict(scores=[digest(work/f'scores-{j}.jsonl') for j in range(PARTS)],
                kept=digest(work/'kept.jsonl'),pairs=sum(splits.values()),splits=splits,
                groups=Counter(groups.values()),rejected=counts,reference=load(OLD/'verified.json')['sha256'],
                requested=NODES,hash_mb=1,nodes=nodes)


if __name__=='__main__':
    work=Path(sys.argv[1])
    if sys.argv[2]=='--keep':
        print(json.dumps(keep(work),indent=2))
    else:
        print(json.dumps(scan(work,Path(sys.argv[2]))))
