"""Cross-check every origin, destination and outcome using exact per-piece masks."""
import json
import os
from pathlib import Path
import subprocess as sp
import sys

from connected import compose, require, digest, load

C_TEST = """
int compare_masks(uint64_t w,uint64_t b,uint64_t k,uint64_t r,uint64_t bishop,
                  uint64_t n,uint64_t p,const uint64_t *masks) {
    struct TbRootMoves moves;
    if (!tb_probe_root_wdl(w,b,k,0,r,bishop,n,p,0,0,0,false,true,&moves)) return 0;
    uint64_t found[6]={0};
    unsigned origin[3]={0};
    for (unsigned i=0;i<moves.size;i++) {
        const struct TbRootMove *m=&moves.moves[i];
        uint64_t from=UINT64_C(1)<<TB_MOVE_FROM(m->move);
        uint64_t to=UINT64_C(1)<<TB_MOVE_TO(m->move);
        if (!(from&b) || TB_MOVE_PROMOTES(m->move)) return 0;
        if (m->tbRank && abs(m->tbRank)!=1000) return 0;
        unsigned index=((from&k)?0:3)+(m->tbRank<0?0:m->tbRank>0?2:1);
        if (found[index]&to) return 0;
        found[index]|=to;
        origin[index/3]++;
    }
    for (int i=0;i<6;i++) if (found[i]!=masks[i]) return 0;
    return origin[0]+origin[1]==moves.size;
}
"""

def check(d, f, tables, scratch, report):
    work=scratch/'src'
    work.mkdir(parents=True)
    for name in ('checker.sh','reprobe.rs','reprobe.c'):
        (work/name).write_bytes((d/'src'/name).read_bytes())
    with (work/'reprobe.c').open('a') as file:
        file.write(C_TEST)
    p=work/'reprobe.rs'
    require(digest(p)==report['sources']['reprobe.rs'])
    p.write_text(compose.changed(p.read_text(), [
        ('    fn prepare_table()', '''    fn compare_masks(w:u64,b:u64,k:u64,r:u64,bishop:u64,n:u64,p:u64,masks:*const u64) -> i32;
    fn prepare_table()'''),
        ('        let mut board = Board', '''        let mut masks=[0u64;6];
        let mut board = Board'''),
        ('            assert!(value <= root);', '''            assert!(value <= root);
            let index=if m.from==bk {0} else {assert_eq!(m.from,unit);3} + value as usize / 2;
            assert_eq!(masks[index] & (1 << m.to), 0);
            masks[index] |= 1 << m.to;'''),
        ('        assert!(count >= 3', '''        let [w,b]=board.pieces;
        // SAFETY: compare_masks only reads the six live masks within this call.
        let ok=unsafe {
            compare_masks(board.occ[0],board.occ[1],w[K]|b[K],b[R],b[B],b[N],w[P],masks.as_ptr())
        };
        assert_eq!(ok,1);
        assert!(count >= 3''')
    ]))
    sp.run(['bash',work/'checker.sh',scratch,f,tables],check=True,stdout=sys.stderr,
           env=dict(os.environ,MANIFEST=str(compose.MANIFEST)))
    out=[]
    for stream in report['streams']:
        k=stream['piece']
        path=d/f'{k}.bin'
        require(digest(path)==stream['sha256'])
        with path.open('rb') as inp:
            r=sp.run([scratch/'check/target/release/reprobe'],stdin=inp,stdout=sp.PIPE,
                     env=dict(os.environ,SYZYGY_DIR=str(tables)),check=True)
        totals=json.loads(r.stdout)
        require(totals==load(d/f'{k}.recheck'))
        out.append(dict(piece=k,rows=sum(w+l for w,l,_ in totals),moves=sum(n for _,_,n in totals)))
    require(sum(r['rows'] for r in out)==report['exercises'])
    require(sum(r['moves'] for r in out)==report['total']['checked_moves'])
    return dict(masks=out,code={k:digest(work/k) for k in ('reprobe.rs','reprobe.c')})


if __name__=='__main__':
    d,f,tables,scratch,meta=map(lambda s: Path(s).resolve(),sys.argv[1:])
    print(json.dumps(check(d,f,tables,scratch,load(meta)),indent=2))
