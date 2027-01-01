"""Separate older games for assessing the root-castle knight ordering rule."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from hashlib import sha256
import sys,os,json
from pathlib import Path
import chess.engine
from census import DATA,HERE,require,digest,load,candidates
sys.path.insert(0,str(DATA))
from delay import configure,search,check

BUDGET=90000
CHECKS=(300000,1200000)


def select():
    archive=load(HERE/'census.json')
    require(archive['archive']==digest(DATA/'all-external.json'))
    first={}
    for row in sorted(archive['rows'],key=lambda r:(r['ply'],r['source'],r['game'])):
        line=' '.join(row['line'].split()[:16])
        first.setdefault(line,row)
    sample=sorted(first,key=lambda line:sha256(line.encode()).digest())[:48]
    require(len(sample)==48)
    for line in sample:
        row=first[line]
        b=chess.Board()
        for token in row['line'].split():
            b.push_uci(token)
        require(row['ply']==b.ply()+1 and b.fen()==row['fen'])
        require((row['castle'],row['reply']) in set(candidates(b)))
        yield b,row


def binaries():
    parent=HERE.parents[1]/'firstpass/trial/target/release/uci'
    trial=HERE/'firstpass/target/release/uci'
    require(digest(parent)==load(DATA/'screen.json')['engines'][1])
    return parent,trial


def run(ref):
    engines=binaries()
    require(digest(ref)==load(DATA/'verified.json')['sha256'])
    sample=list(select())
    def part(i):
        out=[]
        with ExitStack() as stack:
            players=[]
            env=dict(os.environ)
            env.pop('CF_TRACE',None)
            env.pop('CF_REPLIES',None)
            for j,exe in enumerate(engines):
                options=dict(env,CF_REPLIES='1') if j else env
                player=stack.enter_context(chess.engine.SimpleEngine.popen_uci(
                    str(exe.resolve()),timeout=150,env=options))
                configure(player)
                players.append(player)
            sf=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=150))
            require(configure(sf,True)==load(DATA/'verified.json')['reference'])
            for index in range(i,len(sample),4):
                b,row=sample[index]
                lines=[search(p,b,BUDGET) for p in players]
                moves=[line['choice'] for line in lines]
                changed=moves[0]!=moves[1]
                forced=[[search(sf,b,n,m) for m in moves] for n in CHECKS] if changed else []
                out.append(dict(index=index,source=row,lines=lines,forced=forced))
                print(index,changed,*moves,file=sys.stderr,flush=True)
        return out
    with ThreadPoolExecutor(max_workers=4) as pool:
        rows=[row for group in pool.map(part,range(4)) for row in group]
    return dict(census=digest(HERE/'census.json'),engines=[digest(exe) for exe in (*engines,ref)],
                rows=sorted(rows,key=lambda r:r['index']))


def audit(evidence):
    require(evidence['census']==digest(HERE/'census.json'))
    require(evidence['engines']==[*map(digest,binaries()),load(DATA/'verified.json')['sha256']])
    changes=[]
    for index,((b,item),row) in enumerate(zip(select(),evidence['rows'],strict=True)):
        require(index==row['index'] and item==row['source'] and len(row['lines'])==2)
        for line in row['lines']:
            check(b,line,BUDGET)
            require(0<line['used']<=BUDGET)
        a,c=[line['choice'] for line in row['lines']]
        if a==c:
            require(not row['forced'])
            continue
        gains=[]
        for lines,n in zip(row['forced'],CHECKS,strict=True):
            for m,line in zip([a,c],lines,strict=True):
                check(b,line,n)
                require(line['choice']==m)
            gains.append(lines[1]['score']-lines[0]['score'])
        changes.append(dict(index=index,previous=a,trial=c,gains=gains))
    sums=[sum(row['gains'][i] for row in changes) for i in range(len(CHECKS))]
    return dict(cases=len(evidence['rows']),changed=len(changes),budgets=CHECKS,gains=sums,
                positive=all(x>0 for x in sums),details=changes)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'controls.json')),indent=2))
    else:
        evidence=run(Path(sys.argv[1]))
        audit(evidence)
        print(json.dumps(evidence,separators=(',',':')))
