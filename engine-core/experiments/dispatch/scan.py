"""Score every existing attacked-piece composition. Reject changed streams or missing rows."""
from collections import defaultdict
from pathlib import Path
import json
import subprocess
import sys

import chess
from prepare import HERE, digest, require
OLD = HERE.parent/'escapes'
sys.path.insert(0,str(OLD))
from keys import group, load, diagram


def scan(streams,work):
    reference=load(OLD/'keys.json')
    previous=load(OLD/'fallback.json')
    wanted={bytes.fromhex(k):(a,b) for k,a,b in zip(reference['keys'],
            previous['original'].split()[1285:],previous['trial'].split()[1285:],strict=True)}
    tool=work/'grid/target/release/scan'
    counts=defaultdict(lambda:[0]*6)
    records=[]
    examples={}
    matched=0
    for s in reference['streams']:
        k=s['piece']
        path=streams/f'{k}.bin'
        require(digest(path)==s['sha256'] and path.stat().st_size==s['size'])
        dest=work/f'{k}.moves'
        with path.open('rb') as f,dest.open('xb') as out:
            subprocess.run([tool],stdin=f,stdout=out,check=True)
        data=dest.read_bytes()
        raw=path.read_bytes()
        require(len(data)*10==len(raw)*4)
        records.append(dict(piece=k,input=digest(path),answers=digest(dest)))
        last=b''
        for j in range(len(raw)//10):
            row=raw[10*j:10*j+10]
            require(row[:6]>last and row[0]==k)
            last=row[:6]
            left=data[4*j:4*j+2]
            right=data[4*j+2:4*j+4]
            a=left==row[6:8]
            b=right==row[6:8]
            tag=group(row)
            v=counts[tag]
            v[0]+=1
            v[1]+=a
            v[2]+=b
            v[3]+=b and not a
            v[4]+=a and not b
            v[5]+=left!=right
            if row in wanted:
                require(tuple(chess.Move(*m).uci() for m in (left,right))==wanted[row])
                matched+=1
            if a!=b:
                key=tag+('-gain' if b else '-loss')
                if key not in examples:
                    board,best,_=diagram(row)
                    examples[key]=dict(key=row.hex(),fen=board.fen(),best=board.san(best),
                        first=board.san(chess.Move(*left)),trial=board.san(chess.Move(*right)))
    require(matched==len(wanted)==1810)
    require({k:v[0] for k,v in counts.items()}==reference['classes'])
    require(sum(v[0] for v in counts.values())==reference['exercises'])
    def add(cond):
        return [sum(x) for x in zip(*(v for k,v in counts.items() if cond(k)),strict=True)]
    return dict(keys=digest(OLD/'keys.json'),sample=digest(OLD/'fallback.json'),
                checked_sample=matched,streams=records,
                columns=['positions','first','trial','gains','regressions','changed'],
                total=add(lambda _:True),wins=add(lambda k:'-4-' in k),draws=add(lambda k:'-2-' in k),
                pieces={p:add(lambda k:k.startswith(p)) for p in 'nbr'},
                solutions={p:add(lambda k:k.endswith(p)) for p in ('king','quiet','capture')},
                groups=dict(sorted(counts.items())),examples=examples)


if __name__=='__main__':
    print(json.dumps(scan(*map(Path,sys.argv[1:])),indent=2))
