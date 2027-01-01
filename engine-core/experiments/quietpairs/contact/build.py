"""Native scratch copies for the two root castling diagnostics."""
import json,shutil,sys
from hashlib import sha256
from pathlib import Path

HERE=Path(__file__).resolve().parent
EXP=Path('engine-core/experiments').resolve()


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def require(ok):
    if not ok:
        raise ValueError('castle trace invariant')


def build(which):
    work=HERE/which
    source=HERE.parents[1]/which/'trial'
    tests='tests.json' if which=='firstpass' else 'build.json'
    for f,k in json.loads((EXP/which/tests).read_text())['trial_sources'].items():
        require(digest(source/'src'/f)==k)
    require(which in ('firstpass','quietpairs'))
    sha=json.loads((EXP/which/'screen.json').read_text())['engines'][1]
    require(digest(source/'target/release/uci')==sha)
    work.mkdir()
    for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
        shutil.copyfile(source/f,work/f)
    for d in ('src','tests','net','book','weights'):
        shutil.copytree(source/d,work/d)
    f=work/'src/search.rs'
    src=f.read_text()
    for old,new in [
        ('    thread_id: u8,','    thread_id: u8,\n    castle: bool,\n    protect: bool,\n    trace: bool,'),
        ('            thread_id: 0,','''            thread_id: 0,
            castle: false,
            protect: std::env::var_os("CF_REPLIES").is_some(),
            trace: std::env::var_os("CF_TRACE").is_some(),'''),
        ('            legal += 1;\n            let next = depth - 1;', '''            legal += 1;
            if ply == 0 {
                self.castle = mv.kind == K && mv.from.abs_diff(mv.to) == 2;
            }
            let mut reduction = 0;
            let next = depth - 1;'''),
        ('            } else if saving.rescues(b, mv) {', '''            } else if self.protect && self.castle && ply == 1 && mv.kind == N && {
                let enemy = 1 - b.side;
                let king = b.pieces[enemy][K];
                let ring = crate::movegen::attacks(K, king.trailing_zeros() as usize, 0);
                let targets = crate::movegen::attacks(N, mv.to, 0);
                targets & ring != 0 && targets & b.occ[enemy] & !king != 0
            } {
                320_000
            } else if saving.rescues(b, mv) {'''),
        ('                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;', '''
                reduction = reduce;
                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;'''),
        ('            let score = result?;\n            if score > best {\n                best = score;\n                best_move = mv.code();', '''            let score = result?;
            if self.trace && self.castle && ply <= 1 {
                let child = self.frames[ply + 1].pv.first().map(|m|m.code()).unwrap_or_default();
                eprintln!("T {} {} {} {} {} {} {} {} {} {} {} {}",self.nodes,ply,depth,legal,
                    mv.from,mv.to,candidate.priority,reduction,alpha,beta,score,child);
            }
            if score > best {
                best = score;
                best_move = mv.code();'''),
        ('                pv = state.frames[0].pv.iter().map(|m| m.uci()).collect();','''                pv = state.frames[0].pv.iter().map(|m| m.uci()).collect();
                if state.trace {
                    eprintln!("P {} {} {} {}",state.nodes,depth,score,pv.join(" "));
                }''')
    ]:
        require(src.count(old)==1)
        src=src.replace(old,new)
    f.write_text(src)


if __name__=='__main__':
    build(sys.argv[1])
