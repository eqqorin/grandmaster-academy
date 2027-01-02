"""Train on the frozen self-play split and select only by validation error."""
import json, sys, hashlib
from pathlib import Path
import numpy as np

d=Path(sys.argv[1])
data=np.load(d/'set.npz')
split=data['split']
X=data['x'].astype(np.float64)
seed,y,phase=(data[k] for k in ('seed','y','phase'))
tempo=X[:,0,0]-X[:,1,0]
train=np.flatnonzero(split=='train')
assert (len(train),len(y))==(28469,35487)
assert all(len(set(split[data['keys']==key]))==1 for key in np.unique(data['keys']))
goal=.8*y-seed
near=np.abs(y)<=150
plain=[1,2,3,4,5,6,12,13,14,15,17,18,19,20,21,22,23]
BAND=80

def report(rows,pred):
    def metric(mask):
        e=abs(goal[mask]-pred[mask])
        return dict(count=len(e),mae=round(float(e.mean()),6),rmse=round(float(np.sqrt(np.mean(e*e))),6))
    return dict(all=metric(rows),near=metric(rows & near))

def fit(cols,balance):
    rng=np.random.default_rng(150216)
    raw=X[:,:,cols]
    center=raw[train].mean(axis=(0,1))
    scale=raw[train].std(axis=(0,1)).clip(.7,None)
    x=(raw-center)/scale
    w=rng.normal(size=(len(cols),4))*.11
    bias=np.full(4,.5)
    out=rng.normal(size=4)*.22
    turn=np.array([.5])
    variables=[w,bias,out,turn]
    m=[np.zeros_like(p) for p in variables]
    v=[p.copy() for p in m]
    def quant():
        weights=np.rint(256*w/scale[:,None]).astype(np.int64)
        b=np.rint(256*(bias-(center/scale)@w)).astype(np.int64)
        o=np.rint(out*1600).astype(np.int64)
        return weights,b,o
    step=0
    for epoch in range(32):
        for idx in np.array_split(rng.permutation(train),96):
            step+=1
            # Exact rounded forward. Straight-through gradients for rounding.
            W,B,O=quant()
            a=(raw[idx]@W+B).clip(0,1024)
            z=a/256
            diff=z[:,0]-z[:,1]
            net=np.trunc((a[:,0]-a[:,1])@O/4096)
            estimate=np.trunc(net.clip(-BAND,BAND)*phase[idx]/24)
            err=(estimate-goal[idx])/100+turn[0]*tempo[idx]
            sample=np.where(near[idx],balance,1.)
            g=err.clip(-.85,.85)*sample/sample.sum()
            h=g*phase[idx]/24
            # Permit learning back toward the unclipped range.
            h=np.where((abs(net)>=BAND)&(h*net<0),0,h)
            back=h[:,None,None]*np.array([1.,-1.])[None,:,None]*(O/1600)*((z>0)&(z<4))
            gradients=[x[idx].reshape(-1,len(cols)).T@back.reshape(-1,4),
                       back.sum(axis=(0,1)),diff.T@h,np.array([tempo[idx]@g])]
            for j,(p,grad) in enumerate(zip(variables,gradients)):
                grad+=.003*p
                m[j]=.9*m[j]+.1*grad
                v[j]=.999*v[j]+.001*grad*grad
                p-=.006*(.96**epoch)*(m[j]/(1-.9**step))/(np.sqrt(v[j]/(1-.999**step))+1e-8)
    W,B,O=quant()
    a=(raw.astype(np.int64)@W+B).clip(0,1024)
    delta=np.trunc((a[:,0]-a[:,1])@O/4096).astype(np.int32).clip(-BAND,BAND)
    pred=np.trunc(delta*phase/24)
    validation=report(split=='validation',pred)
    obj=validation['all']['mae']+.5*validation['near']['mae']
    return dict(features=cols,weight=balance,validation=validation,objective=round(obj,7),
                tempo=round(100*float(turn[0]),5),w=W.tolist(),bias=B.tolist(),out=O.tolist()),delta,pred

rows=[fit(cols,w) for cols in (plain,sorted(plain+[8,9])) for w in (1,2)]
j=min(range(4),key=lambda k: rows[k][0]['objective'])
model,delta,pred=rows[j]
np.save(d/'expected.npy',delta)
summary=dict(numpy=np.__version__,selected=j,variants=[x[0] for x in rows],
    corpus=hashlib.sha256((d/'corpus.json').read_bytes()).hexdigest(),
    validation_baseline=report(split=='validation',np.zeros_like(seed)),
    test_baseline=report(split=='test',np.zeros_like(seed)),
    test=report(split=='test',pred),
    predictions=hashlib.sha256(delta.astype('<i4').tobytes()).hexdigest())
print(json.dumps(summary,indent=2))
