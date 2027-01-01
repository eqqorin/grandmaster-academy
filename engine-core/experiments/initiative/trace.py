"""Instrument a scratch build for a deterministic search on the archived game."""
from pathlib import Path
from shutil import copytree, ignore_patterns
import sys

src, dst = map(Path,sys.argv[1:])
copytree(src, dst, ignore=ignore_patterns("target","wasmcheck","parity.txt"))
f = dst / "src/search.rs"
s = f.read_text()
def inject(at,extra):
    global s
    if s.count(at)!=1:
        raise ValueError(at)
    s=s.replace(at,at+extra)

inject('        let mut quiet_checks = None;', '''
        let watch = ply == 1 && b.pieces[1][K] == 1 << 58 && b.pieces[0][N] == 1 << 16;
        if watch { eprintln!("castle {} {} {} {}", depth,alpha,beta,self.nodes); }
''')
inject('                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;', '''
                if watch && mv.from == 16 && mv.to == 33 {
                    eprintln!("Nb5-scout {} {} {} {} {} {} {}", depth,legal,reduce,alpha,beta,value,self.nodes);
                }''')
inject('            let score = result?;\n            if score > best {\n                best = score;\n                best_move = mv.code();', '''
                if watch {
                    eprintln!("leader {} {} {} {} {}",depth,mv.uci(),score,alpha,self.nodes);
                }''')
f.write_text(s)
