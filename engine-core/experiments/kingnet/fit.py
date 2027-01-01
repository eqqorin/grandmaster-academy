"""Deterministic CPU-only training and export of the shared integer network."""
from pathlib import Path
import json,sys,numpy as np
work=Path(sys.argv[1])
data=np.load(work/'set.npz')
S=data['split']
X=data['x'].astype(float)
seed,y,phase=[data[k] for k in ('seed','y','phase')]
idx=np.nonzero(S=='train')[0]
rng=np.random.default_rng(230315)
# Search handles forcing replies. Fit a side-to-move nuisance term but
# keep the deployed residual independent of the player on move.
tempo=X[:,0,0]-X[:,1,0]
X=X[:,:,1:]
scale=X[idx].std(axis=(0,1)).clip(.7,None)
center=X[idx].mean(axis=(0,1))
Z=(X-center)/scale
goal=.8*y-seed
hidden=8
w=rng.normal(size=(23,hidden))*.11
bias=np.ones(hidden)*.5
out=rng.normal(size=hidden)*.15
t=np.array([.5])
params=[w,bias,out,t]
m=[np.zeros_like(p) for p in params]
v=[p.copy() for p in m]
k=0
for epoch in range(28):
    for sl in np.array_split(rng.permutation(idx),112):
        k+=1
        z=Z[sl]
        a=(z@w+bias).clip(0,4)
        diff=a[:,0]-a[:,1]
        coef=phase[sl]/24
        err=(diff@out*coef + tempo[sl]*t[0] - goal[sl]/100)
        g=err.clip(-1.2,1.2)/len(sl)
        h=g*coef
        back=(h[:,None,None]*np.array([1.,-1.])[None,:,None])*out*((a>0)&(a<4))
        grads=[z.reshape(-1,23).T@back.reshape(-1,hidden),back.sum(axis=(0,1)),diff.T@h,np.array([tempo[sl]@g])]
        for j,(p,grad) in enumerate(zip(params,grads)):
            grad+=p*.002
            m[j]=m[j]*.9+grad*.1
            v[j]=v[j]*.999+grad*grad*.001
            p-=.006*(.95**epoch)*(m[j]/(1-.9**k))/(np.sqrt(v[j]/(1-.999**k))+1e-8)
W=np.rint(256*w/scale[:,None]).astype(int)
B=np.rint(256*(bias-(center/scale)@w)).astype(int)
O=np.rint(out*100*16).astype(int)
assert max(np.abs(p).max() for p in [W,B,O])<2048
# Exact signed integer arithmetic, with a hard cap before taper.
act=(X.astype(int)@W+B).clip(0,1024)
raw=np.trunc((act[:,0]-act[:,1])@O/4096).astype(int)
correction=raw.clip(-110,110)
np.save(work/'net-expected.npy',correction)
delta=np.trunc(correction*phase/24).astype(int)
def stats(mask):
    def result(a):
        return dict(mae=float(np.abs(a[mask]).mean()),rmse=float(np.sqrt(np.mean(a[mask]**2))))
    return dict(count=int(mask.sum()),seed=result(goal),net=result(goal-delta),
                median_abs_delta=float(np.median(abs(delta[mask]))),saturated=int((abs(raw[mask])>=110).sum()))
print(json.dumps(dict(numpy=np.__version__,tempo_fit_cp=float(t[0]*100),
            metrics={s:stats(S==s) for s in ('train','validation','test')},
            near_equal_test=stats((S=='test') & (abs(y)<=150))),indent=2))
path=work/'trial/src/eval/kingnet.rs'
src=path.read_text().split('pub(super) fn score(')[0]
path.write_text(src+'''pub(super) fn score(features: [[i16; 24]; 2]) -> i32 {
    const W: [[i16; 8]; 23] = '''+str(W.tolist())+''';
    const BIAS: [i32; 8] = '''+str(B.tolist())+''';
    const OUT: [i32; 8] = '''+str(O.tolist())+''';
    let values=features.map(|x|{
        let mut acc=BIAS;
        for i in 0..23 {
            for j in 0..8 {
                acc[j]+=i32::from(x[i+1])*i32::from(W[i][j]);
            }
        }
        let mut value=0;
        for j in 0..8 {
            value+=acc[j].clamp(0,1024)*OUT[j];
        }
        value
    });
    ((values[0]-values[1])/4096).clamp(-110,110)
}
''')
