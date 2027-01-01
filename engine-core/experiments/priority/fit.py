"""Conditional logit with one target per legal quiet choice set."""
from pathlib import Path
import sys,json
import numpy as np
import scipy.optimize
from sampling import HERE,WIDTH,SCALE,BOUND,ROLES,digest,require,load

RIDGES=(2,16,128)


def read(work):
    meta=load(HERE/'sample.json')
    for path,sha in meta['files'].items():
        require(digest(work/path)==sha)
    F=np.load(work/'features.npy',allow_pickle=False)
    moves=np.load(work/'moves.npy',allow_pickle=False)
    rows=list(map(json.loads,(work/'inputs.jsonl').read_text().splitlines()))
    require(len(rows)==meta['total'] and F.shape==(len(moves),7) and len(moves)==meta['total_moves'])
    require(np.array_equal(np.cumsum([r[5] for r in rows]),[r[4]+r[5] for r in rows]))
    require(all(0<=r[6]<r[5] and r[5]>1 for r in rows))
    return F,rows,moves


def split(F,rows,role):
    ids=np.array([r[1]==role for r in rows])
    ns=np.array([r[5] for r in rows])
    x=F[np.repeat(ids,ns)].astype(np.int32)
    sizes=ns[ids]
    start=sizes.cumsum()-sizes
    labels=start+np.array([r[6] for r in rows if r[1]==role])
    require(len(x)==sum(sizes) and len(labels)==len(sizes)>0)
    return x,start,labels,sizes


def objective(w,reg,x,start,labels,sizes):
    v=w[x].sum(axis=1)
    v-=np.repeat(np.maximum.reduceat(v,start),sizes)
    p=np.exp(v)
    z=np.add.reduceat(p,start)
    loss=np.log(z).sum()-v[labels].sum()+.5*reg*(w@w)
    p/=np.repeat(z,sizes)
    p[labels]-=1
    gradient=reg*w
    for column in x.T:
        gradient+=np.bincount(column,p,minlength=len(w))
    return loss,gradient


def raw(weights,x):
    return np.clip(weights[x].sum(axis=1,dtype=np.int32),-BOUND,BOUND)


def stats(weights,subset):
    x,start,labels,sizes=subset
    s=raw(weights,x)
    delta=s-np.repeat(s[labels],sizes)
    nll=np.log(np.add.reduceat(np.exp(delta/SCALE),start))
    higher=np.add.reduceat((delta>0).astype(int),start)
    tied=np.add.reduceat((delta==0).astype(int),start)
    rank=higher+(tied+1)*.5
    credit=(higher==0)/tied
    return dict(count=len(labels),choices=len(x),loss=float(nll.mean()),rank=float(rank.mean()),
                top=float(credit.mean()),unique_top=int(sum((higher==0)&(tied==1))),
                saturated=int(sum(abs(s)==BOUND))),nll


def source(weights):
    require(len(weights)==WIDTH)
    lines=[', '.join(map(str,weights[i:i+16])) for i in range(0,len(weights),16)]
    return 'const HINT: [i16; 1298] = [\n'+''.join('    '+s+',\n' for s in lines)+'];\n'


def fit(work):
    F,rows,_=read(work)
    train=split(F,rows,'train')
    valid=split(F,rows,'validation')
    grids=[]
    params=[]
    zeros=np.zeros(WIDTH,dtype=np.float64)
    for reg in RIDGES:
        result=scipy.optimize.minimize(objective,zeros,method='L-BFGS-B',jac=True,
                args=(reg,*train),options=dict(maxiter=300,ftol=1e-9,gtol=1e-5))
        require(result.success and np.isfinite(result.x).all() and max(abs(result.x))*SCALE<32767)
        w=np.rint(result.x*SCALE).astype(np.int16)
        params.append(w)
        report,_=stats(w,valid)
        grids.append(dict(penalty=reg,iterations=result.nit,train_loss=float(result.fun),validation=report))
        print(reg,result.nit,report['loss'],file=sys.stderr,flush=True)
    best=min(range(len(grids)),key=lambda i:(grids[i]['validation']['loss'],-RIDGES[i]))
    w=params[best]
    with (work/'weights.rs').open('x') as out:
        out.write(source(w))
    np.save(work/'weights.npy',w)
    return dict(sample=digest(HERE/'sample.json'),scale=SCALE,clip=BOUND,candidates=grids,
                chosen=best,penalty=RIDGES[best],weights=digest(work/'weights.rs'),
                values=digest(work/'weights.npy'))


def compare(work):
    sel=load(HERE/'selection.json')
    require(sel['sample']==digest(HERE/'sample.json') and sel['values']==digest(work/'weights.npy'))
    w=np.load(work/'weights.npy',allow_pickle=False)
    require(source(w)==(HERE/'weights.rs').read_text() and sel['weights']==digest(HERE/'weights.rs'))
    F,rows,_=read(work)
    metrics={}
    for role in ROLES:
        subset=split(F,rows,role)
        uniform,base=stats(np.zeros_like(w),subset)
        method,loss=stats(w,subset)
        metrics[role]=dict(uniform=uniform,policy=method)
        if role=='validation':
            require(method==sel['candidates'][sel['chosen']]['validation'])
        if role=='test':
            keys=np.array([r[2] for r in rows if r[1]==role])
            delta=loss-base
            means=np.array([np.mean(delta[keys==g]) for g in sorted(set(keys))])
            sample=np.random.default_rng(68437).choice(means,(10000,len(means))).mean(axis=1)
            bootstrap=dict(groups=len(means),better=int(sum(means<0)),worse=int(sum(means>0)),
                           delta=float(means.mean()),interval95=np.quantile(sample,[.025,.975]).tolist())
    return dict(selection=digest(HERE/'selection.json'),scores=metrics,bootstrap=bootstrap,
                min_weight=int(w.min()),max_weight=int(w.max()))


if __name__=='__main__':
    work=Path(sys.argv[1])
    result=fit(work) if sys.argv[2]=='--fit' else compare(work)
    print(json.dumps(result,indent=2))
