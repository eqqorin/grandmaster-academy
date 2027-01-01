"""Cold independent searches. Do not count a chosen key as a proved mate."""
from pathlib import Path
import json,sys,gzip,hashlib
from collections import Counter
import chess.engine

HERE=Path(__file__).resolve().parent
LIMITS=(256,1024,10000)


def require(v):
    if not v:raise ValueError("Invalid search or proof")


def read(path):
    return gzip.decompress(path.read_bytes()) if path.suffix=='.gz' else path.read_bytes()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load(path):
    return json.loads(read(path))


def positions(data):
    for line in data.decode().splitlines():
        n,code,fen,key=line.split('|')
        yield int(n),chess.Board(fen),key


def run(binary,path):
    data=read(path)
    result=dict(input=sha(data),binary=sha(binary.read_bytes()),limits=list(LIMITS),rows=[])
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()),timeout=180) as engine:
        for i,(n,b,key) in enumerate(positions(data)):
            rows=[]
            for limit in LIMITS:
                r=engine.analyse(b,chess.engine.Limit(nodes=limit),game=object())
                pv=' '.join(m.uci() for m in r.get('pv',[]))
                rows.append([r['nodes'],r['depth'],r['score'].relative.mate(),pv])
            result['rows'].append([n,rows])
            if (i+1)%1000==0:print(i+1,file=sys.stderr,flush=True)
    print(json.dumps(result,separators=(',',':')))


def check():
    data=read(HERE/'keys.txt.gz')
    proof=load(HERE/'verified-keys.json.gz')
    require(proof['sha256']==sha(data))
    engines=[load(HERE/(k+'.json.gz')) for k in ('control','trial')]
    hashes=[load(HERE/'lock.json')['engines'][0],load(HERE/'observations.json')['binary']]
    for e,h in zip(engines,hashes,strict=True):
        require(e['binary']==h and e['input']==sha(data) and e['limits']==list(LIMITS))
    hits=[[set(),set()] for _ in LIMITS]
    mates=[[set(),set()] for _ in LIMITS]
    effort=[dict(control=0,trial=0,less=0,more=0,changed_lines=0) for _ in LIMITS]
    incomplete=[]
    mismatches=[]
    seen=set()
    counts=Counter()
    for (n,b,key),solution,left,right in zip(positions(data),proof['lines'],engines[0]['rows'],engines[1]['rows'],strict=True):
        require(n==left[0]==right[0]==solution['n'] and key==solution['key'])
        require(b.board_fen() not in seen)
        seen.add(b.board_fen())
        for k,(limit,p,q) in enumerate(zip(LIMITS,left[1],right[1],strict=True)):
            v=effort[k]
            v['control']+=p[0]
            v['trial']+=q[0]
            v['less']+=int(q[0]<p[0])
            v['more']+=int(q[0]>p[0])
            v['changed_lines']+=int(q[3]!=p[3])
            for j,(nodes,depth,mate,line) in enumerate([p,q]):
                require(0<=nodes<=limit and depth>=0)
                counts['nodes']+=nodes
                counts['searches']+=1
                if depth==0 or nodes==0 or not line:
                    incomplete.append([n,limit,j])
                    continue
                after=b.copy()
                moves=line.split()
                for m in moves:after.push_uci(m)
                if moves[0]==key:hits[k][j].add(n)
                if mate in (1,2):
                    if mate!=2 or moves[0]!=key or len(moves)!=3 or not after.is_checkmate():
                        mismatches.append([n,limit,j,mate,line])
                    else:
                        require(moves[1] in solution['answers'])
                        mates[k][j].add(n)
    def summary(sets):
        a,b=sets
        return dict(control=len(a),trial=len(b),gains=sorted(b-a),losses=sorted(a-b))
    prior=load(HERE.parent/'invasion/count.json')['total_unique']
    permutations,legal,selected=map(int,(HERE/'progress.log').read_text().splitlines()[-1].split())
    require(selected==len(seen)==proof['exercises'] and permutations==1048576)
    require(prior==50736034 and counts['searches']==6*selected)
    return dict(generated=permutations,screened=legal,eligible=selected,defenses=proof['defenses'],
                alternatives=proof['alternative_roots'],prior=prior,unique=prior+selected,
                keys=proof['sha256'],engines=hashes,work=dict(counts),effort=effort,incomplete=incomplete,
                false_mates=mismatches,results=[dict(limit=n,move=summary(a),mate=summary(b))
                for n,a,b in zip(LIMITS,hits,mates,strict=True)])


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(check(),indent=2))
    elif sys.argv[1]=='--pack':
        for f in map(Path,sys.argv[2:]):
            raw=f.read_bytes()
            require(raw)
            target=HERE/(f.name+'.gz')
            with target.open('xb') as stream:stream.write(gzip.compress(raw,compresslevel=9,mtime=0))
            require(read(target)==raw)
    else:
        run(Path(sys.argv[1]),Path(sys.argv[2]))
