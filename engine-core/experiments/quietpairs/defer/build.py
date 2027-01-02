"""Try a unique leading move before sorting, in a scratch copy only."""
from pathlib import Path
import hashlib,shutil,sys

HERE=Path(__file__).resolve().parent
OLD=HERE.parents[1]/'firstpass/trial'
TRIAL=HERE/'trial'
FILE=TRIAL/'src/search.rs'
BASE='cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5'
STUB='fn deferred(_moves: &[Candidate]) -> Option<Candidate> { None }'


def require(ok):
    if not ok:
        raise ValueError('Invalid scratch trial')


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def setup():
    require(digest(OLD/'target/release/uci')==BASE)
    require(digest(OLD/'src/search.rs')=='1cecd66e13a0c5452493dc337d2201a7f742d4bcf1ccff37e981488b00801aaa')
    TRIAL.mkdir()
    for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
        shutil.copyfile(OLD/f,TRIAL/f)
    for d in ('src','tests','net','book','weights'):
        shutil.copytree(OLD/d,TRIAL/d)
    FILE.write_text(FILE.read_text()+'\n'+STUB+'\n'+(HERE/'ordering.rs').read_text())


def apply():
    require('unexpected eager sort' in (HERE/'red.log').read_text())
    code=FILE.read_text()
    for old,new in [
        (STUB,(HERE/'defer.rs').read_text()),
        ('    fn order(&mut self, b: &Board, ply: usize, hash_move: u16, captures_only: bool) {',
         '''    fn order(&mut self, b: &Board, ply: usize, hash_move: u16, captures_only: bool) {
        self.collect_candidates(b, ply, hash_move, captures_only);
        self.frames[ply].moves.sort_unstable_by_key(|m| -m.priority);
    }

    fn collect_candidates(&mut self, b: &Board, ply: usize, hash_move: u16, captures_only: bool) {'''),
        ('        frame.moves.sort_unstable_by_key(|m| -m.priority);',''),
        ('        self.order(b, ply, hash_move, false);','''        self.collect_candidates(b, ply, hash_move, false);
        let first = if ply != 0 && !pv_node {
            deferred(&self.frames[ply].moves)
        } else {
            None
        };
        if first.is_none() {
            self.frames[ply].moves.sort_unstable_by_key(|m| -m.priority);
        }'''),
        ('            let candidate = self.frames[ply].moves[i];\n            let mv = candidate.mv;\n            let advanced =',
         '            let candidate = candidate_at(&mut self.frames[ply].moves, i, first);\n            let mv = candidate.mv;\n            let advanced =')
    ]:
        require(code.count(old)==1)
        code=code.replace(old,new)
    FILE.write_text(code)


if __name__=='__main__':
    {'setup':setup,'apply':apply}[sys.argv[1]]()
