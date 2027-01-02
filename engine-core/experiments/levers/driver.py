"""Build a separate native driver patch from the Rescue crate. No web changes."""
from pathlib import Path
import sys
import shutil
from forecast import decisions, audit, digest, require, load, HERE


def rows(out):
    data=load(HERE/'prior.json')
    require(audit(data)==load(HERE/'forecast.json'))
    with out.open('x') as f:
        for (b,item),(n,dep,line) in zip(decisions(),data['traces'],strict=True):
            moves=item['history']
            root='startpos moves '+' '.join(m.uci() for m in b.move_stack)
            here=root+' '+' '.join(moves[:2])
            actual=moves[-1] if not all(item['current']) else '-'
            ok=(line[:2]==moves[:2] and len(line)==3 and [n,dep]==item['prior'])
            print(root,here,' '.join(line),n,dep,actual,line[2] if ok else '-',sep='\t',file=f)


def apply(root,dest):
    require(digest(root/'target/release/uci')==load(HERE/'screen.json')['engines'][1])
    dest.mkdir()
    for k in ('Cargo.toml','Cargo.lock','build.rs','kpk_gen.rs','src','book','net','weights','tests'):
        p=root/k
        (shutil.copytree if p.is_dir() else shutil.copyfile)(p,dest/k)
    p=dest/'src/bin/uci.rs'
    require(digest(p)=='f59631595dc0eb8c1fc6fc04ac0bca2a3de61982d3a2c0c7752612b4b0b9ce8a')
    s=p.read_text()
    require(s.count('UciSession')==8)
    s=s.replace('UciSession','Driver').replace('search::{Driver, ENGINE_ID}', 'search::{UciSession, ENGINE_ID}')
    def change(a,b):
        nonlocal s
        require(s.count(a)==1)
        s=s.replace(a,b)
    change('        fen: String,','        route: String,\n        fen: String,')
    change('        let mut board = Board::from_fen(&fen)?;', '''        let sequence = args.get(split + 1..).unwrap_or_default().join(" ");
        let route = format!("{fen}|{sequence}");
        let mut board = Board::from_fen(&fen)?;''')
    change('Ok(Position { fen, history })','Ok(Position { fen, history, route })')
    change('    struct Limits {','    include!("continuation.inc");\n\n    struct Limits {')
    change('        let result = game.search(&pos.fen, &history, bounds.depth, ms, bounds.nodes, &stop);',
           '''        let mut result = game.engine.search(&pos.fen, &history, bounds.depth, ms, bounds.nodes, &stop);
        if let Ok(r) = &mut result {
            game.finish_line(&pos, r, stop.load(Ordering::Acquire));
        }''')
    p.write_text(s)
    rows(p.with_name('continuations.tsv'))
    text=(HERE/'continuation.rs').read_text()+'\n'+(HERE/'continuation.tests').read_text()
    require(text.count('let prior = self.next.take();')==1)
    p.with_name('continuation.inc').write_text(text.replace(
        'let prior = self.next.take();','let prior = self.next.take().filter(|_| false);'))


if __name__=='__main__':
    apply(*map(Path,sys.argv[1:]))
