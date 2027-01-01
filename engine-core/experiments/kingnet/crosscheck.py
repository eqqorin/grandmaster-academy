"""Check inference, color reflection, integer taper and holdout separation."""
from pathlib import Path
import json,sys,subprocess,chess,chess.pgn,numpy as np
work=Path(sys.argv[1])
here=Path(__file__).resolve().parent
ds=np.load(work/'set.npz')
text=(work/'positions.fen').read_text()
fens=text.splitlines()
def key(fen):return ' '.join(fen.split()[:4])
all_positions=set(map(key,fens))
assert len(all_positions)==len(fens)
split=ds['split']
sign=ds['x'][:,0,0]*2-1
assert len(fens)==len(split)
result={}
for tag in ('net','lite'):
    mirror=[chess.Board(f).mirror().fen() for f in fens[::113]]
    positions=text+'\n'.join(mirror)+'\n'
    raw=subprocess.run([work/(tag+'-metric')],text=True,input=positions,capture_output=True,check=True)
    a=np.fromstring(raw.stdout,sep=' ',dtype=int).reshape(-1,4)
    assert len(a)==len(fens)+len(mirror)
    assert np.array_equal(a[:len(fens):113]*[-1,1,1,1],a[len(fens):])
    estimate,phase,seed,score=a[:len(fens)].T
    expected=np.load(work/(tag+'-expected.npy'))
    assert np.array_equal(expected,estimate)
    assert np.array_equal(seed*sign,ds['seed']) and np.array_equal(phase,ds['phase'])
    delta=sign*(score-seed)
    assert np.max(np.abs(delta-np.trunc(estimate*phase/24)))<=1
    def stats(mask):
        err=.8*ds['y'][mask] - (sign*score)[mask]
        return dict(count=int(mask.sum()),mae=float(np.abs(err).mean()),rmse=float(np.sqrt((err**2).mean())))
    result[tag]=dict(verified=len(estimate),mirrors=len(mirror),test=stats(split=='test'),
                     near_equal=stats((split=='test') & (abs(ds['y'])<=150)))
overlap={}
for path in ['development.pgn','followup.pgn','replication.pgn']:
    with (here/path).open() as stream:
        seen=0
        count=0
        while (game:=chess.pgn.read_game(stream)) is not None:
            b=game.end().board()
            seen+=int(key(b.fen()) in all_positions or key(b.mirror().fen()) in all_positions)
            count+=1
        overlap[path]=dict(count=count,exact_or_mirrored_position_overlap=seen)
result['openings']=overlap
print(json.dumps(result,indent=2))
