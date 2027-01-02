"""Build a second implementation of the same four-unit evaluator, for timing only."""
from pathlib import Path
import hashlib, shutil, sys

d=Path(sys.argv[1])
p=d/'fused'
p.mkdir()
for name in ('Cargo.toml','Cargo.lock','build.rs','kpk_gen.rs','kppk_gen.rs','book','net','weights','src','tests','examples'):
    source=d/'compact'/name
    (shutil.copytree if source.is_dir() else shutil.copy2)(source,p/name)
f=p/'src/eval/fitted.rs'
assert hashlib.sha256(f.read_bytes()).hexdigest()=='777e8d5200f6538c49aeb64c32a1718939b2cd2442bba10a0a5868e463abb75e'
s=f.read_text()
begin=s.index('#[inline]\npub(super) fn inputs')
end=s.index('const WIDTH:')
new="""#[inline(always)]
fn attack(b: &Board, c: usize, map: &[Control; 2]) -> i32 {
    let a = &map[c];
    let d = &map[1 - c];
    let us = &b.pieces[c];
    let them = &b.pieces[1 - c];
    let ring = d.by[K];
    let zone = ring | forward(ring, 1 - c);
    let undef = !d.all;
    let weak = undef | (!d.twice & (ring | d.by[Q]));
    let minor = a.by[N] | a.by[B];
    let targets = b.occ[1 - c] & !(them[P] | them[K]);
    let half = if c == 0 { 0xffffffff00000000 } else { 0xffffffff };
    let count = |mask: u64| u64::from(mask.count_ones());
    let mut sum = 0x8000_8000_8000_8000u64.wrapping_add(pack(BIAS));
"""
columns=[1,2,3,4,5,6,12,13,14,15,17,18,19,20,21,22,23]
assert 'const INDEX: [usize; WIDTH] = '+str(columns)+';' in s
expressions=s[s.index('    [\n        i16::from(c == b.side)'):end].splitlines()[1:25]
for i,k in enumerate(columns):
    expr=expressions[k].strip().rstrip(',')
    if k==1: expr='a.attackers as u64'
    new+=f'    sum = sum.wrapping_add(({expr}).wrapping_mul(TERMS[{i}]));\n'
new+="""    decode(sum)
}

#[inline(always)]
pub(super) fn pressure(b: &Board, map: &[Control; 2]) -> i32 {
    ((attack(b, 0, map) - attack(b, 1, map)) / 4096).clamp(-80,80)
}

"""
s=s[:begin]+new+s[end:]
s=s.replace('const INDEX:', '#[cfg(test)]\nconst INDEX:')
s=s.replace('#[inline(always)]\nfn perspective', '#[cfg(test)]\nfn perspective')
s=s.replace('    let mut value = 0;', '''    decode(total)
}

#[inline(always)]
fn decode(total: u64) -> i32 {
    let mut value = 0;''')
s=s.replace('#[inline(always)]\npub(super) fn score', '#[cfg(test)]\nfn score')
f.write_text(s)
src=p/'src/eval.rs'
text=src.read_text()
q='fitted::score([0,1].map(|c| fitted::inputs(b,c,&map)))'
assert text.count(q)==1
src.write_text(text.replace(q,'fitted::pressure(b, &map)'))
