"""Trace every root choice on both confirmation positions. Only use fixed-node searches."""
from pathlib import Path
import sys,shutil
from hashlib import sha256

HERE=Path(__file__).resolve().parent
base=HERE.parent/'trial'
out=HERE/'trial'
def digest(p):
    return sha256(p.read_bytes()).hexdigest()
if digest(base/'src/search.rs')!='1cecd66e13a0c5452493dc337d2201a7f742d4bcf1ccff37e981488b00801aaa':
    raise ValueError('expected firstpass')
out.mkdir()
for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
    shutil.copyfile(base/f,out/f)
for d in ('src','tests','net','book','weights'):
    shutil.copytree(base/d,out/d)
f=out/'src/search.rs'
src=f.read_text()
for old,new in [
('        let mut quiet_checks = None;', '''        static MODE: LazyLock<u8> = LazyLock::new(|| match std::env::var("CROWN_ROOT").as_deref() {
            Ok("off") => 0,
            Ok("one") => 1,
            _ => u8::MAX,
        });
        let mut quiet_checks = None;'''),
('            legal += 1;\n            let next = depth - 1;', '''            legal += 1;
            let mut seen = (0, -INF, -INF);
            let next = depth - 1;'''),
('                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;', '''                let reduce = if ply == 0 { reduce.min(*MODE) } else { reduce };
                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;
                seen = (reduce, value, -INF);'''),
('                    // A reduced fail-high must survive a full-depth scout.\n                    value = -self.negamax(b, next, ply + 1, -alpha - 1, -alpha)?;', '''                    // A reduced fail-high must survive a full-depth scout.
                    value = -self.negamax(b, next, ply + 1, -alpha - 1, -alpha)?;
                    seen.2 = value;'''),
('            let score = result?;\n            if score > best {\n                best = score;\n                best_move = mv.code();', '''            let score = result?;
            if ply == 0 {
                eprintln!("{} {} {} {} {} {} {} {} {} {} {}", depth,legal,mv.from,mv.to,
                          candidate.priority,alpha,beta,seen.0,seen.1,seen.2,score);
            }
            if score > best {
                best = score;
                best_move = mv.code();''')
]:
    if src.count(old)!=1:
        raise ValueError(old)
    src=src.replace(old,new)
f.write_text(src)
