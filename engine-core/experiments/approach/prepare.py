"""Create one isolated search experiment from the archived default."""
from pathlib import Path
import subprocess as sp
import sys

import shutil

HERE = Path(__file__).resolve().parent
D = Path(sys.argv[1]).resolve()
label = sys.argv[2]
if label not in ('control', 'threefold', 'trace', 'detail', 'guard', 'alone', 'reply'):
    raise ValueError('Unsupported variant')
revision='41c5b8ee57832cdd2ec4cb00ce1e490d517cd1c0'
out = D/label
out.mkdir()
archive=sp.check_output(['git','archive',revision,'--',*['engine-core/'+p for p in
    ('build.rs','kpk_gen.rs','Cargo.toml','Cargo.lock','book','net','weights','src','tests')]])
sp.run(['tar','-x','--strip-components=1','-C',out],input=archive,check=True)
src=out/'src/search.rs'
text=src.read_text()
def change(old,new):
    global text
    if text.count(old) != 1:
        raise ValueError('Unexpected search source')
    text=text.replace(old,new)

if label == 'detail':
    change('        let pv_node = beta > alpha + 1;', '''        let target = (ply==2 || ply==3) && b.pieces[0][B]&4!=0 && b.pieces[1][K] & (1u64<<54)!=0;
        if target {eprintln!("F {ply} {depth} {alpha}/{beta} n={} {}", self.nodes,b.to_fen());}
        let pv_node = beta > alpha + 1;''')
    change('                    return Some(score);\n                }\n            }\n        }\n        // Earlier roots', '''                    if target {eprintln!("  TT {score}");}
                    return Some(score);
                }
            }
        }
        // Earlier roots''')
    change('            return Some(beta);\n        }\n        // Never pass','''            if target {eprintln!("  RFP estimate={estimate:?}");}
            return Some(beta);
        }
        // Never pass''')
    change('            if -probe? >= beta {','''            if -probe? >= beta {
                if target {eprintln!("  NULL estimate={estimate:?}");}''')
    change('            let score = result?;\n            if score > best {','''            let score = result?;
            if target && (score>best || mv.uci()=="d5d8") {eprintln!("  {ply} {} val={score}",mv.uci());}
            if score > best {''')
elif label == 'trace':
    change('        let selective = !pv_node', '''        let watch = ply == 1 && b.side == 1 && b.pieces[0][B] & 4 != 0;
        if watch {eprintln!("START depth={depth} window={alpha}/{beta} n={}",self.nodes);}
        let selective = !pv_node''')
    change('            if trim\n                && !quiet_checks','''            if watch && mv.uci() == "g8g7" {eprintln!("  KG7 d={depth} i={i} trim={trim} best={best} a={alpha} b={beta}");}
            if trim
                && !quiet_checks''')
    change('                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;', '''                if watch && mv.uci()=="g8g7" {eprintln!("  depth={depth} reduction={reduce} next={next}");}
                let mut value = -self.negamax(b, next - reduce, ply + 1, -alpha - 1, -alpha)?;
                if watch && mv.uci()=="g8g7" {eprintln!("  scout={value}");}''')
    change('            let score = result?;\n            if score > best {','''            let score = result?;
            if watch && (score>best || mv.uci()=="g8g7") {eprintln!("  {} val={score} best={best}",mv.uci());}
            if score > best {''')
elif label in ('guard', 'alone', 'reply'):
    change('                    && !advanced\n                    && !self.frames[ply].killers', '''                    && !advanced
                    && !escort
                    && !self.frames[ply].killers''')
    change('            let trim = selective', '''            let escort = mv.kind == K && b.pieces[b.side][Q] != 0 && {
                let foe = b.pieces[1-b.side][K].trailing_zeros() as usize;
                (mv.to % 8).abs_diff(foe % 8) <= 2 && (mv.to / 8).abs_diff(foe / 8) <= 2
            };
            let trim = selective''')
    if label == 'reply':
        change('let escort = mv.kind', 'let escort = ply > 0 && mv.kind')
src.write_text(text)
if label in ('trace', 'detail', 'guard', 'threefold'):
    prior = HERE.parent/'repetitions'
    with (prior/'search.patch').open('rb') as f:
        sp.run(['patch', '-p1', '--batch', '--fuzz=0', '-d', out], stdin=f, check=True)
    shutil.copyfile(prior/'repeats.rs', out/'src/search/repeats.rs')
