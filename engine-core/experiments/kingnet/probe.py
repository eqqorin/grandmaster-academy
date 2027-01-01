"""Instrument a disposable Rust checkout; never include this in the web build."""
from pathlib import Path
p=Path('src/eval.rs')
s=p.read_text()
mark='emit(PRESSURE, kingnet::score(features));'
assert s.count(mark)==1
p.write_text(s.replace(mark,'''for v in features.iter().flatten() { print!("{} ",v); }
        emit(PRESSURE,0);'''))
Path('src/bin/signals.rs').write_text("""use std::io::{self,BufRead};
use gma_engine::{Board,eval};
fn main() {
    for line in io::stdin().lock().lines() {
        let b=Board::from_fen(&line.expect("line")).expect("valid FEN");
        let score=eval::evaluate(&b);
        println!("{}",score);
    }
}
""")
