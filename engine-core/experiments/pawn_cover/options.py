"""Compare two activation rules on a copy of the broad trial, separate from the engine."""
from contextlib import ExitStack
from pathlib import Path
import os
import subprocess
import sys
import chess.engine
from reference import CORE, root, result, configure
from research import read, write
from sample import board


def instrument(revision,work):
    tree = work / 'options'
    tree.mkdir(parents=True,exist_ok=True)
    archive=subprocess.check_output(['git','archive',revision,'--','src','Cargo.toml','Cargo.lock',
                                     'kpk_gen.rs','build.rs','weights','net','book'],cwd=CORE)
    subprocess.run(['tar','-xf','-'],input=archive,cwd=tree,check=True)
    path=tree/'src/search.rs'
    code=path.read_text().replace('mod cover;', '''mod cover;
static POLICY: LazyLock<u8> = LazyLock::new(||std::env::var("COVER_POLICY").ok()
    .and_then(|v|v.parse().ok()).unwrap_or_default());''')
    code=code.replace('    cover: cover::Cover,','    cover: cover::Cover,\n    active: bool,')
    code=code.replace('            cover: cover::Cover::default(),','            cover: cover::Cover::default(),\n            active: false,')
    code=code.replace('let mut radius = if depth == 1 {','''
        let preferred = self.frames[0].pv.first().is_some_and(|m|
            m.kind==P && m.from.abs_diff(m.to)==16 && self.cover.0 & (1u64<<m.to)!=0);
        self.active |= match *POLICY {
            1 => true,
            2 => preferred,
            3 => depth>=4,
            _ => false,
        };
        let mut radius = if depth == 1 {''')
    code=code.replace('ply == 1 && self.cover.sacrifice', 'ply == 1 && self.active && self.cover.sacrifice')
    path.write_text(code)
    path=tree/'src/search/cover.rs'
    path.write_text(path.read_text().replace('struct Cover(u64)','struct Cover(pub(super) u64)'))
    subprocess.run(['cargo','build','--locked','--release','--bin','uci'],cwd=tree,check=True,
                   env=dict(os.environ,CARGO_TARGET_DIR=str(work/'options-target')))
    return work/'options-target/release/uci'


def sample(binary):
    cases=[('original',root(),[10000,50000,89792,100000,200000,1000000])]
    for r in read('wide')['records']:
        if r['default']['move']!=r['trial']['move']:
            cases.append(('wide-'+str(r['index']),board(r['source']),[10000]))
    for r in read('observed')['records']:
        limits=[s['nodes'] for s in r['steps'] if 'deeper' in s]
        if limits:
            cases.append(('played-'+str(r['index']),board(read('played')[r['index']]),limits))
    labels=['previous','broad','preferred','depth4']
    records=[]
    with ExitStack() as stack:
        engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(binary),
                 env=dict(os.environ,COVER_POLICY=str(i)),timeout=120)) for i in range(4)]
        for e in engines:
            configure(e)
        for key,b,limits in cases:
            for n in limits:
                row={k:result(e,b,n) for k,e in zip(labels,engines,strict=True)}
                print(key,n,' '.join(v['san'] for v in row.values()),flush=True)
                records.append(dict(source=key,nodes=n,**row))
    write('options',records)


if __name__=='__main__':
    sample(instrument(sys.argv[1],Path(sys.argv[2]).resolve()))
