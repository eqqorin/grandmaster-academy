"""Generate diagrams in canonical order and verify every successor with a second move generator."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import os
import subprocess as sp
import sys

HERE = Path(__file__).resolve().parent
BASE = HERE.parent/'continuation'
MANIFEST = HERE.parent/'passers/syzygy.sha256'


def original(name, expected):
    b = (BASE/name).read_bytes()
    if sha256(b).hexdigest() != expected:
        raise ValueError(name)
    return b.decode()


def changed(text, substitutions):
    for old, new in substitutions:
        if text.count(old) != 1:
            raise ValueError(old)
        text = text.replace(old, new)
    return text


def sources(dest):
    raw = original('separated.c','96030f886ad5d5200c12a579b03eb8db112119a03905dc6c9308a3a9a423e648')
    first = raw.index('    for (int col=')
    last = raw.index('        U pawns=', first)
    raw = raw[:first]+'''    for (int a=8;a<48;a++) for (int b=8;b<48;b++) {
        if (file(a)>=file(b) || (a>=32 && b>=32) || rank(a)!=layout) continue;
'''+raw[last:]
    raw = changed(raw, [
        ('two non-adjacent white pawns','Black defending against two white pawns'),
        ('for (int unit=0;unit<64;unit++) {','''for (int unit=0;unit<64;unit++) {
                if (!pawn_attacks(a,unit) && !pawn_attacks(b,unit)
                    && (abs(file(wk)-file(unit))>1 || abs(rank(wk)-rank(unit))>1)) continue;'''),
        ('pawns,0,0,0,true);','pawns,0,0,0,false);'),
        ('pawns,0,0,0,true,true,&choices)','pawns,0,0,0,false,true,&choices)'),
        ('choices.size>12','choices.size>22'),
        ('{kind,layout,col,wk,bk,unit,','{kind,a,b,wk,bk,unit,'),
        ('int layout=0;layout<4','int layout=1;layout<=5'),
        ('    return true;\n}\n\nint main','    return fflush(stdout)==0 && fflush(stderr)==0;\n}\n\nint main'),
    ])
    (dest/'generate.c').write_text(raw)
    rust = original('reprobe.rs','77b2b42be640b071875371f78197a41321d8e6b98c5bf0eeea9a501993f56c82')
    start = rust.index('        let [kind, group, file')
    end = rust.index('        let mut pieces', start)
    rust = rust[:start]+'''        let [kind, left, right, wk, bk, unit] = prev.map(usize::from);
        assert!((1..=3).contains(&kind) && wk < 64 && bk < 64 && unit < 64);
        assert!((8..48).contains(&left) && (8..48).contains(&right));
        assert!(left % 8 < right % 8 && left.min(right) < 32);
        let group = left / 8 - 1;
'''+rust[end:]
    rust = changed(rust, [
        ('[[0u64; 3]; 4]','[[0u64; 3]; 5]'),
        ('side: 0, rights','side: 1, rights'),
        ('        board.key = board.compute_key();','''        let mut white = board;
        white.side = 0;
        let attacking = white.attackers_to(unit);
        assert_ne!(attacking[P] | attacking[K], 0);
        board.key = board.compute_key();'''),
    ])
    (dest/'reprobe.rs').write_text(rust)
    (dest/'reprobe.c').write_text(original('reprobe.c','25299ac5be69853e1c5546dd68b6bfe40eb692332058daea86ed3efe5b7f0517'))
    script = original('reprobe.sh','a6616ef27f72eab3bce54b405ba431e6bc02a3237b79516317ff34a490630c77')
    script = changed(script, [
        ('E="$PWD/engine-core/experiments/continuation"','E="$D/src"'),
        ('$E/../passers/syzygy.sha256','$MANIFEST'),
    ])
    (dest/'checker.sh').write_text(script)


def compile_tools(d, fathom, tables):
    work=d/'src'
    work.mkdir()
    sources(work)
    sp.run(['bash',work/'checker.sh',d,fathom,tables],check=True,
           env=dict(os.environ,MANIFEST=str(MANIFEST)))
    include='-I'+str(fathom/'src')
    sp.run(['gcc','-std=c11','-Wall','-Wextra','-Werror','-O3',include,'-c',
            work/'generate.c','-o',work/'generate.o'],check=True)
    sp.run(['gcc','-pthread',work/'generate.o',d/'check/table.o','-o',d/'generate'],check=True)


def run(d, tables, kind):
    log, data, proof = [d/f'{kind}.{s}' for s in ('log','bin','recheck')]
    if not log.exists() and not data.exists():
        with data.open('xb') as out,log.open('x') as err:
            sp.run([d/'generate',tables,str(kind)],stdout=out,stderr=err,check=True)
    counts = [list(map(int,l.split())) for l in log.read_text().splitlines()]
    if (len(counts)!=5 or any(k!=kind or rank!=i+1 for i,(k,rank,*_) in enumerate(counts))
            or data.stat().st_size!=10*sum(r[4]+r[5] for r in counts)):
        raise ValueError(f'Incomplete stream {kind}')
    print('Enumerated',kind,counts,flush=True)
    if not proof.exists():
        with data.open('rb') as inp,proof.open('x') as out:
            sp.run([d/'check/target/release/reprobe'],stdin=inp,stdout=out,
                   env=dict(os.environ,SYZYGY_DIR=str(tables)),check=True)
    print('Checked',kind,proof.read_text(),flush=True)


if __name__=='__main__':
    dest,fathom,tablebase = [Path(p).resolve() for p in sys.argv[1:4]]
    if sys.argv[4:]==['--build']:
        compile_tools(dest,fathom,tablebase)
    elif sys.argv[4:]==['--generate']:
        with ThreadPoolExecutor(max_workers=3) as workers:
            list(workers.map(lambda k: run(dest,tablebase,k),range(1,4)))
    else:
        raise ValueError("Specify --build or --generate")
