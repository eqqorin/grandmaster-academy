from census import HERE, DATA, digest, require, load
from pathlib import Path
import shutil,sys

parent=HERE.parent/'trial'
trial=HERE/'locked'
base=parent/'src/eval.rs'
require(digest(base)=='71605171c9cd7d749ff1e8a341e6e3f9eea541660f714ebdfbd281d5cc3a391b')
require(digest(parent/'target/release/uci')==load(DATA/'screen.json')['engines'][1])
for name,sha in load(DATA/'tests.json')['trial_sources'].items():
    require(digest(parent/'src'/name)==sha)
file=trial/'src/eval.rs'
s=base.read_text()+'\n'+(HERE/'closed.rs').read_text()
if sys.argv[1]=='--setup':
    trial.mkdir()
    for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
        shutil.copyfile(parent/f,trial/f)
    for d in ('src','tests','net','book','weights'):
        shutil.copytree(parent/d,trial/d)
    file.write_text(s)
elif sys.argv[1]=='--apply':
    require(file.read_text()==s)
    require('missed closed shelter' in (HERE/'red.log').read_text())
    old='            emit(SHIELD_GAP, s * holes as i32);'
    new='''            // Credit a sealed rook file only while the lock is intact.
            // A lone advanced pawn or a rook with blocked sight gets no credit.
            let third_gap = forward(forward(missing, c) & !us[P], c) & us[P];
            let lock = forward(third_gap & (FILE_A | FILE_H), c) & them[P];
            let credit = if lock != 0 && them[Q] != 0 && them[R] != 0 {
                let enemy = lock.trailing_zeros() as usize;
                let behind = ahead(enemy, c) & (FILE_A << (enemy % 8));
                2 * u32::from(attacks(R, enemy, occ) & behind & them[R] != 0)
            } else {
                0
            };
            emit(SHIELD_GAP, s * (holes - credit) as i32);'''
    require(s.count(old)==1)
    file.write_text(s.replace(old,new))
else:
    raise ValueError(sys.argv[1])
