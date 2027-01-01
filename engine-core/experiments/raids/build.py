"""Apply a queen capture extension to a disposable firstpass copy."""
from pathlib import Path
import hashlib,shutil,sys

HERE=Path(__file__).resolve().parent
OLD=HERE.parents[1]/'firstpass/trial'
TRIAL=HERE/'trial'
FILE=TRIAL/'src/search.rs'
BASE='cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5'



def require(ok):
    if not ok:
        raise ValueError('Invalid scratch trial')


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def setup():
    require(digest(OLD/'target/release/uci')==BASE)
    require(digest(OLD/'src/search.rs')=='1cecd66e13a0c5452493dc337d2201a7f742d4bcf1ccff37e981488b00801aaa')
    require(digest(OLD/'src/eval.rs')=='71605171c9cd7d749ff1e8a341e6e3f9eea541660f714ebdfbd281d5cc3a391b')
    TRIAL.mkdir()
    for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
        shutil.copyfile(OLD/f,TRIAL/f)
    for d in ('src','tests','net','book','weights'):
        shutil.copytree(OLD/d,TRIAL/d)
    original=FILE.read_text()
    anchor='mod forks;'
    require(original.count(anchor)==1)
    with_tests=original.replace(anchor,anchor+'\n'+STUB)
    FILE.write_text(with_tests+'\n'+(HERE/'tests.rs').read_text())


STUB='fn queen_raid(_: &Board, _: Move, _: usize, _: bool) -> bool { false }'


def apply():
    red=(HERE/'red.log').read_text()
    require('2 passed; 1 failed' in red and 'missing queen raid' in red)
    code=FILE.read_text()
    for before,after in [
        (STUB,(HERE/'raid.rs').read_text()),
        ('            let undo = self.nnue.make_move(b, mv);\n            if b.checked(1 - b.side) || (trim',
         '''            let raid = queen_raid(b, mv, ply, check) && self.extensions < MAX_EXTENSIONS;
            let undo = self.nnue.make_move(b, mv);
            if b.checked(1 - b.side) || (trim'''),
        ('            let next = depth - 1;',
         '''            let extra = u8::from(raid && !b.in_check());
            self.extensions += extra;
            let next = depth - 1 + extra;'''),
        ('            let score = result?;', '            self.extensions -= extra;\n            let score = result?;')
    ]:
        require(code.count(before)==1)
        code=code.replace(before,after)
    FILE.write_text(code)


if __name__=='__main__':
    {'setup':setup,'apply':apply}[sys.argv[1]]()
