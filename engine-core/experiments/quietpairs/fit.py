"""A paired, robust fit of quantized tapered weights. Only the locked model sees test scores."""
from hashlib import sha256
from io import StringIO
from pathlib import Path
import json,subprocess,sys
import numpy as np
import scipy.linalg
import scipy.sparse as sp
from examples import HERE,require,load,digest

PENALTIES=(16,64,256,1024)
GAINS=(0.25,0.5,1.0)


def export(work,program,rows):
    fens=''.join(fen+'\n' for r in rows for fen in r[3])
    raw=subprocess.check_output([program],text=True,input=fens)
    stream=StringIO(raw)
    n,start,border,phase=map(int,stream.readline().split())
    require(start==5 and border==373 and phase==24)
    w=np.array([list(map(int,stream.readline().split())) for _ in range(n)],dtype=np.int32)
    m=np.loadtxt(stream,dtype=np.int32,ndmin=2)
    require(m.shape==(2*len(rows),n+3) and w.shape==(n,2))
    return w,m,sha256(raw.encode()).hexdigest()


def read(work):
    meta=load(HERE/'labels.json')
    source=work/'kept.jsonl'
    require(digest(source)==meta['kept'])
    rows=list(map(json.loads,source.read_text().splitlines()))
    require(len(rows)==meta['pairs'])
    roles=np.array([r[1] for r in rows])
    groups=np.array([r[2] for r in rows])
    for role in ('train','validation','test'):
        require(int(sum(roles==role))==meta['splits'][role])
        require(len(set(groups[roles==role]))==meta['groups'][role])
    require(sum(meta['groups'].values())==len(set(groups)))
    return rows,roles,groups


def hand_score(m,w):
    # Rust truncates signed integer division toward zero.
    taper=m[:,0]
    product=m[:,3:]@w
    value=product[:,0]*taper+product[:,1]*(24-taper)
    return np.sign(value)*(np.abs(value)//24)


def combined(m,w):
    require(np.array_equal(hand_score(m,w),m[:,1]))
    return (m[:,2]-m[:,1]).reshape((-1,2))


def predict(m,w,offset):
    return hand_score(m,w).reshape((-1,2))+offset


def errors(y,pred):
    residual=pred.astype(np.float64)-y
    return (residual**2).mean(axis=1)+(residual[:,0]-residual[:,1])**2


def report(y,pred):
    r=pred-y
    diff=y[:,0]-y[:,1]
    guess=pred[:,0]-pred[:,1]
    decisive=np.abs(diff)>=30
    return dict(pairs=len(y),loss=float(errors(y,pred).mean()),
                absolute_mae=float(np.mean(abs(r))),absolute_rmse=float(np.sqrt(np.mean(r**2))),
                difference_rmse=float(np.sqrt(np.mean((guess-diff)**2))),
                clear=int(sum(decisive)),correct=int(sum(decisive & (diff*guess>0))),
                reversed=int(sum(decisive & (diff*guess<0))),tied=int(sum(decisive & (guess==0))))


def design(m,y):
    v=sp.csr_matrix(m[:,8:],dtype=float)
    t=m[:,0:1]/24.0
    z=sp.hstack((v.multiply(t),v.multiply(1-t)),format='csr')
    target=y.reshape(-1).astype(float)-m[:,2]
    diff=z[0::2]-z[1::2]
    mat=sp.vstack((z,diff),format='csr')
    return mat,np.r_[target,target[0::2]-target[1::2]],np.r_[np.ones(len(target)),np.full(len(y),2.)]


def robust(mat,y,factor,reg):
    coef=np.zeros(mat.shape[1])
    for _ in range(5):
        residual=mat@coef-y
        weights=factor*np.minimum(1.0,100/np.maximum(np.abs(residual),1e-12))
        gram=(mat.T@mat.multiply(weights[:,None])).toarray()
        gram.flat[::len(gram)+1]+=reg
        coef=scipy.linalg.solve(gram,mat.T@(weights*y),assume_a='pos')
    require(np.all(np.isfinite(coef)))
    return coef.reshape(2,-1).T


def change(w,d,gain):
    cap=np.full(w.shape,16,dtype=np.int32)
    cap[5:373]=40
    delta=np.zeros_like(w)
    delta[5:]=np.rint(d*gain).astype(np.int32)
    return w+np.clip(delta,-cap,cap)


def rust(weights):
    return ('// Offline search coefficients selected on validation openings only.\n'
            'pub const PAIR_PARAMS: EvalParams = EvalParams {\n    weights: [\n'+
            ''.join(f'        Weight::new({a}, {b}),\n' for a,b in weights)+
            '    ],\n};\n')


def fit(work):
    rows,roles,_=read(work)
    pairs=[row for row in rows if row[1]!='test']
    w,m,sha=export(work,work/'ordinary',pairs)
    y=np.array([r[4] for r in pairs],dtype=np.int32)
    train=roles[roles!='test']=='train'
    val=m[np.repeat(~train,2)]
    base=combined(val,w)
    dataset=design(m[np.repeat(train,2)],y[train])
    results=[]
    choices=[]
    for reg in PENALTIES:
        d=robust(*dataset,reg)
        for gain in GAINS:
            changed=change(w,d,gain)
            stats=report(y[~train],predict(val,changed,base))
            results.append(dict(ridge=reg,gain=gain,stats=stats))
            choices.append((stats['loss'],gain,-reg,len(results)-1,changed))
        print('completed',reg,file=sys.stderr,flush=True)
    _,_,_,ix,selected=min(choices,key=lambda x:x[:4])
    require(np.array_equal(w[:5],selected[:5]))
    out=work/'weights.rs'
    with out.open('x') as f:
        f.write(rust(selected))
    diff=selected-w
    np.save(work/'selected.npy',selected)
    return dict(labels=digest(HERE/'labels.json'),input=digest(work/'ordinary'),
                features=sha,weights=digest(out),weights_array=digest(work/'selected.npy'),
                validation=report(y[~train],val[:,2].reshape((-1,2))),candidates=results,
                choice=ix,selected=results[ix],modified_by_phase=np.count_nonzero(diff,axis=0).tolist(),
                terms=len(w),changes_after_pst=diff[373:].tolist())


def comparison(work,program):
    saved=load(HERE/'selection.json')
    require(digest(HERE/'weights.rs')==saved['weights'] and digest(work/'selected.npy')==saved['weights_array'])
    require(digest(work/'ordinary')==saved['input'] and saved['labels']==digest(HERE/'labels.json'))
    selected=np.load(work/'selected.npy',allow_pickle=False)
    require(rust(selected)==(HERE/'weights.rs').read_text())
    rows,roles,groups=read(work)
    w,m,sha=export(work,work/'ordinary',rows)
    w2,candidate,other=export(work,program,rows)
    require(np.array_equal(w,w2) and np.array_equal(m[:,:2],candidate[:,:2]))
    require(np.array_equal(m[:,3:],candidate[:,3:]))
    expect=predict(m,selected,combined(m,w))
    require(np.array_equal(expect.reshape(-1),candidate[:,2]))
    y=np.array([r[4] for r in rows],dtype=np.int32)
    old=m[:,2].reshape((-1,2))
    scores={}
    for role in ('train','validation','test'):
        use=roles==role
        scores[role]=dict(previous=report(y[use],old[use]),trial=report(y[use],expect[use]))
    require(scores['validation']['trial']==saved['selected']['stats'] and
            scores['validation']['previous']==saved['validation'])
    use=roles=='test'
    ids=groups[use]
    delta=errors(y[use],expect[use])-errors(y[use],old[use])
    by_group=np.array([np.mean(delta[ids==g]) for g in sorted(set(ids))])
    gen=np.random.default_rng(40117)
    values=gen.choice(by_group,size=(10000,len(by_group))).mean(axis=1)
    return dict(probe=digest(program),features=sha,trial=other,weights=saved['weights'],
                checked=len(m),scores=scores,
                test_groups=dict(n=len(by_group),improved=int(sum(by_group<0)),
                     worsened=int(sum(by_group>0)),mean_delta=float(np.mean(by_group)),
                     interval95=np.quantile(values,[.025,.975]).tolist()))


if __name__=='__main__':
    result=fit(Path(sys.argv[1])) if len(sys.argv)==2 else comparison(*map(Path,sys.argv[1:]))
    print(json.dumps(result,indent=2))
