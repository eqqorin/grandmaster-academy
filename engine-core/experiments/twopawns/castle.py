"""Isolated trial against the website, requiring the original source tree."""
from pathlib import Path
import shutil,sys
src,dst=map(Path,sys.argv[1:])
shutil.copytree(src,dst,ignore=shutil.ignore_patterns('target','scripts','trainer','data'))
p=dst/'src/search.rs'
s=p.read_text()
def replace(old,new):
    global s
    if s.count(old)!=1: raise ValueError(old)
    s=s.replace(old,new)
replace('self.evaluator.evaluate(b))','self.evaluator.evaluate(b) + uncastled(b, 1-b.side) - uncastled(b, b.side))')
replace('fn terminal(b:', '''fn uncastled(b: &Board, side: usize) -> i32 {
    let opponent=&b.pieces[1-side];
    if opponent[Q]==0 || opponent[R]==0 || b.rights & (3 << (2*side))!=0 {
        return 0;
    }
    let king=b.pieces[side][K].trailing_zeros() as usize;
    if (3..=4).contains(&(king%8)) {
        15 + 12 * opponent[R].count_ones().min(2) as i32
    } else { 0 }
}

fn terminal(b:''')
replace('} else if frame.killers[0] == code {','''} else if mv.kind==K && mv.from.abs_diff(mv.to)==2 {
                225_000
            } else if frame.killers[0] == code {''')
replace('&& !self.frames[ply].killers.contains(&mv.code())','&& !(mv.kind==K && mv.from.abs_diff(mv.to)==2)\n                    && !self.frames[ply].killers.contains(&mv.code())')
p.write_text(s)
