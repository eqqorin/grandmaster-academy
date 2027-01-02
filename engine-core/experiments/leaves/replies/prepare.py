"""Compare shallow interior selectivity controls on an instrumented research copy."""
from pathlib import Path
import shutil
import json
import hashlib
import sys

here = Path(__file__).resolve().parent
base = Path(sys.argv[1])
out = here/'trial'
record = json.loads(Path('engine-core/experiments/leaves/build.json').read_text())

def require(v):
    if not v:
        raise ValueError('unexpected trial source')

for f, h in record['trial_sources'].items():
    require(hashlib.sha256((base/'src'/f).read_bytes()).hexdigest() == h)
out.mkdir()
for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
    shutil.copyfile(base/f, out/f)
for d in ('src','tests','net','book','weights'):
    shutil.copytree(base/d, out/d)
path = out/'src/search.rs'
src = path.read_text()
src += """
fn reply_controls(ply: usize, mask: u8) -> bool {
    static CONTROL: LazyLock<u8> = LazyLock::new(|| match std::env::var("CROWN_REPLIES").as_deref() {
        Ok("lmr") => 1,
        Ok("pruning") => 2,
        Ok("both") => 3,
        _ => 0,
    });
    protect_reply(*CONTROL, ply, mask)
}

#[inline]
fn protect_reply(mode: u8, ply: usize, mask: u8) -> bool {
    (1..=3).contains(&ply) && (mode & mask) != 0
}

#[cfg(test)]
#[test]
fn reply_controls_are_interior_only() {
    for ply in 0..80 {
        for mode in 0..4 {
            for mask in [1, 2] {
                let expected = matches!(ply, 1..=3) && (mode == mask || mode == 3);
                assert_eq!(protect_reply(mode, ply, mask), expected);
            }
        }
    }
}
"""
for old, new in [
    ('let selective = !pv_node', 'let selective = !pv_node && !reply_controls(ply, 2)'),
    ('let reduce = if depth >= 3', 'let reduce = if depth >= 3 && !reply_controls(ply, 1)'),
    ('            legal += 1;\n            let next = depth - 1;', '''            legal += 1;
            let mut seen = (0, -INF, -INF);
            let next = depth - 1;'''),
    ('                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;',
     '''                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;
                seen = (reduce, value, -INF);'''),
    ('                    // A reduced fail-high must survive a full-depth scout.\n                    value = -self.negamax(b, next, ply + 1, -alpha - 1, -alpha)?;',
     '''                    // A reduced fail-high must survive a full-depth scout.
                    value = -self.negamax(b, next, ply + 1, -alpha - 1, -alpha)?;
                    seen.2 = value;'''),
    ('            let score = result?;\n            if score > best {\n                best = score;\n                best_move = mv.code();',
     '''            let score = result?;
            if ply == 0 && *TRACE {
                eprintln!("{} {} {} {} {} {} {} {} {} {}", depth,legal,mv.uci(),
                          candidate.priority,alpha,beta,seen.0,seen.1,seen.2,score);
            }
            if score > best {
                best = score;
                best_move = mv.code();''')
]:
    require(src.count(old)==1)
    src=src.replace(old,new)
src += '\nstatic TRACE: LazyLock<bool> = LazyLock::new(|| std::env::var_os("CROWN_TRACE").is_some());\n'
path.write_text(src)
