"""Build outside the repository sources. Never add an oracle to a match engine."""
from pathlib import Path
import sys
import shutil
from build import HERE,require,digest,load
from history import edit


def create(work):
    p=work/'history/trial'
    meta=load(HERE/'pilot.json')
    require(digest(p/'target/release/uci')==meta['engine'])
    require(digest(p/'src/search.rs')==meta['search'])
    require(digest(p/'src/search/capture.rs')==digest(HERE/'capture.rs'))
    root=work/'oracle'
    root.mkdir()
    for name in ('src','net','tests','weights','book'):
        shutil.copytree(p/name,root/name)
    for name in ('Cargo.toml','Cargo.lock','build.rs','kpk_gen.rs'):
        shutil.copyfile(p/name,root/name)
    shutil.copyfile(HERE/'draw.rs',root/'src/search/draw.rs')
    edit(root/'src/search.rs',[
        ('mod capture;','mod capture;\nmod draw;'),
        ('    fn evaluate(&mut self, b: &Board) -> i32 {','''    fn evaluate(&mut self, b: &Board) -> i32 {
        if draw::drawn(b) {
            return 0;
        }''')
    ])


if __name__=='__main__':
    create(Path(sys.argv[1]))
