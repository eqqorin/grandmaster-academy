"""Project the same observations onto inexpensive masks with robust regression."""
from pathlib import Path
import json,sys,numpy as np
work=Path(sys.argv[1])
data=np.load(work/'set.npz')
s=data['split']
x,seed,y,phase=[data[k] for k in ('x','seed','y','phase')]
# Exclude extra slider lookups and retain just one safe-check feature.
selected=[0,2,5,8,12,13,14,15,17,19,21,23]
X=(x[:,0]-x[:,1])[:,selected]
goal=.8*y-seed
train=s=='train'
a=(X*phase[:,None]/24)[train]
b=goal[train]
w=np.zeros(a.shape[1])
for _ in range(20):
    c=1/(1+((b-a@w)/110)**2)
    w=np.linalg.solve((a.T*c)@a+np.eye(len(selected))*160,(a.T*c)@b)
weights=np.rint(w*.62).astype(int)
weights[0]=0 # tempo is a nuisance term
raw=X@weights
np.save(work/'lite-expected.npy',raw.clip(-58,58))
delta=np.trunc(raw.clip(-58,58)*phase/24)
def stats(mask):
    def outcome(r):
        return dict(mae=float(abs(r[mask]).mean()),rmse=float(np.sqrt((r[mask]**2).mean())))
    return dict(count=int(mask.sum()),seed=outcome(goal),light=outcome(goal-delta),
                median_abs_delta=float(np.median(abs(delta[mask]))),saturated=int((abs(raw[mask])>=58).sum()))
print(json.dumps(dict(selected=selected,coefficients=w.tolist(),weights=weights.tolist(),
    metrics={k:stats(s==k) for k in ('train','validation','test')},
    near_equal_test=stats((s=='test') & (abs(y)<=150))),indent=2))
src=(work/'trial/src/eval/kingnet.rs').read_text().split('pub(super) fn score(')[0]
formula=' + '.join(f'({v})*i32::from(x[{i}])' for i,v in zip(selected,weights) if v)
(work/'light/src/eval/kingnet.rs').write_text(src+'''#[inline(always)]
pub(super) fn score(features: [[i16; 24]; 2]) -> i32 {
    let side = |x:[i16;24]| '''+formula+''';
    (side(features[0])-side(features[1])).clamp(-58,58)
}
''')
