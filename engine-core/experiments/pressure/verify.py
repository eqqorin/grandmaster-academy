"""Independent numerical, mirror, held-out opening and cache checks."""
from pathlib import Path
import subprocess as sp
import sys, json, chess, chess.pgn, hashlib, shutil, numpy as np

HERE=Path(__file__).resolve().parent
d=Path(sys.argv[1])
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def key(b):
    m=b.mirror()
    return min(x.board_fen() for x in (b,m,b.transform(chess.flip_horizontal),m.transform(chess.flip_horizontal)))

probe=d/'probe'
probe.mkdir()
for name in ('Cargo.toml','Cargo.lock','build.rs','kpk_gen.rs','kppk_gen.rs','book','net','weights','src'):
    p=d/'compact'/name
    (shutil.copytree if p.is_dir() else shutil.copy2)(p,probe/name)
p=probe/'src/eval.rs'
t=p.read_text()
mark='            score.mg += pressure;'
assert t.count(mark)==1
p.write_text(t.replace(mark,'            print!("{} ",pressure);\n'+mark))
(probe/'src/bin/delta.rs').write_text("""
use gma_engine::{Board,eval};
use std::io::{self,BufRead};
fn main() -> Result<(),String> {
    let mut evaluator=eval::Evaluator::default();
    for line in io::stdin().lock().lines() {
        let b=Board::from_fen(&line.map_err(|e| e.to_string())?)?;
        let base=eval::evaluate(&b);
        assert_eq!(base,evaluator.evaluate(&b));
        let score=evaluator.search_score(&b);
        assert_eq!(score,evaluator.search_score(&b));
        println!("{} {}",base,score);
    }
    Ok(())
}
""")
sp.run(['cargo','build','--locked','--release','--bin','delta'],cwd=probe,check=True)
book=set()
with (HERE/'development.pgn').open() as f:
    while (g:=chess.pgn.read_game(f)):
        assert not g.errors
        b=g.board()
        for i,m in enumerate(g.mainline_moves(),1):
            b.push(m)
            if i in (8,16):book.add(key(b))
assert len(book)==128
fens=(d/'positions.fen').read_text().splitlines()
assert len(fens)==35487
mirrors=[]
overlap=[]
for i,fen in enumerate(fens):
    b=chess.Board(fen)
    assert b.is_valid()
    if key(b) in book:overlap.append(i)
    if i%97==0:mirrors.append(b.mirror().fen())
assert not overlap
raw='\n'.join(fens+mirrors)+'\n'
def dump(lines):
    out=sp.check_output([probe/'target/release/delta'],input=lines.encode())
    return [list(map(int,r.split())) for r in out.splitlines()]
rows=np.array(dump(raw))
n=len(fens)
assert rows.shape==(n+len(mirrors),4)
assert (rows[:,0]==rows[:,1]).all()
assert (rows[n:,0]==-rows[:n:97,0]).all()
assert (rows[n:,2:]==rows[:n:97,2:]).all()
expected=np.load(d/'expected.npy')
assert np.array_equal(rows[:n,0],expected)
test=np.load(d/'set.npz')
assert np.array_equal(rows[:n,2],test['seed']*(2*test['x'][:,0,0]-1))
assert np.max(np.abs(rows[:n,3]-rows[:n,2]))<=80
assert np.max(np.abs(rows[:n,3]-rows[:n,2]-np.trunc(expected*test['phase']/24)*(2*test['x'][:,0,0]-1)))<=1
off=dump('4k3/3p4/8/8/8/8/3P4/4K3 w - - 0 1\n4k3/3p4/8/8/8/8/3P4/3QK3 w - - 0 1\n')
assert all(len(r)==2 and r[0]==r[1] for r in off)
sig=hashlib.sha256(rows[:n,0].astype('<i4').tobytes()).hexdigest()
assert sig==json.loads((HERE/'fit.json').read_text())['predictions']
print(json.dumps(dict(rows=n,mirrors=len(mirrors),corrections=sig,book_overlap=len(overlap),
    opening_diagrams=len(book),book=sha(HERE/'development.pgn'),queenless_checks=len(off),
    search=sha(d/'compact/src/eval.rs'),model=sha(d/'compact/src/eval/fitted.rs')),indent=2))
