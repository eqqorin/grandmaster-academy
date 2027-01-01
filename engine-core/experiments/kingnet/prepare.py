"""Read two previously labelled self-play sets and remove cross-split duplicates."""
from pathlib import Path
import sys, subprocess, hashlib, json, collections, chess
import numpy as np
src,work=map(Path,sys.argv[1:])
here=Path(__file__).resolve().parent
digests={}
def read(p):
    bs=(src/p).read_bytes()
    digests[p]=hashlib.sha256(bs).hexdigest()
    return list(map(json.loads,bs.splitlines()))
groups={}
rows={}
def add(split,key,fen,score):
    assert groups.setdefault(key,split)==split
    if score is None or abs(score)>650 or 'q' not in fen.split()[0] or 'Q' not in fen.split()[0]:
        return
    uid=' '.join(fen.split()[:4])
    if uid in rows:
        if rows[uid] and rows[uid][0]!=split:
            rows[uid]=None
        return
    rows[uid]=(split,key,fen,score)
for dataset,source,stem,shards in [('quietpairs','decisions','scores',6),('pawnnet','positions','part',5)]:
    path=f'{dataset}/{source}.jsonl'
    inputs=read(path)
    indices=set()
    for n in range(shards):
        for i,key,*values in read(f'{dataset}/{stem}-{n}.jsonl'):
            assert i not in indices and key==digests[path]
            indices.add(i)
            split,opening,fen,*moves=inputs[i]
            if dataset=='pawnnet':
                add(split,opening,fen,values[0])
                continue
            assert len(moves)==len(values)==2
            pos=chess.Board(fen)
            for move,(score,_,_) in zip(moves,values):
                pos.push_uci(move)
                add(split,opening,pos.fen(),score)
                pos.pop()
    assert len(indices)==len(inputs)
data=[r for r in rows.values() if r]
positions=''.join(r[2]+'\n' for r in data)
(work/'positions.fen').write_text(positions)
proc=subprocess.run([work/'trial/target/release/signals'],input=positions,text=True,capture_output=True,check=True)
x=np.fromstring(proc.stdout,sep=' ',dtype=np.int32).reshape(len(data),49)
assert np.all((x[:,0]+x[:,24])==1)
sign=2*x[:,0]-1
split,keys,fen,cp=map(np.asarray,zip(*data))
phase=np.array([min(24,sum(1 if v in 'nb' else 2 if v=='r' else 4 if v=='q' else 0 for v in f.split()[0].lower())) for f in fen])
np.savez(work/'set.npz',x=x[:,:48].reshape(-1,2,24),seed=x[:,-1]*sign,y=sign*cp,phase=phase,split=split,keys=keys)
print(json.dumps(dict(files=digests,positions=collections.Counter(split),groups=collections.Counter(groups.values()),
       positions_with_labels=hashlib.sha256(json.dumps(data).encode()).hexdigest(),signals=hashlib.sha256(proc.stdout.encode()).hexdigest()),indent=2))
