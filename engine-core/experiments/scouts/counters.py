"""Count actual reduction decisions in a private diagnostic build, outside timed play."""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

import chess.engine

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'quiescence'))
from fixed import configure, digest, positions


def once(file, before, after):
    src = file.read_text()
    if src.count(before)!=1:
        raise ValueError(file)
    file.write_text(src.replace(before,after))


def build(d):
    trial = d/'trial'
    for name,checksum in {
        'src/search.rs':'2b21455eec001864517956ba68d54dd0d245fb808f45c0401f7d23bdf820c95a',
        'src/bin/uci.rs':'4588da2f9927b682e3c8d318d8e260d3c778239eba7c1b15564848e0db3deffe',
        'src/search/scouts.rs':'225a65714c52d3ea1880065ed76f4af01ad51993d5b55ea932ea06b2d4b462c0',
    }.items():
        if digest(trial/name)!=checksum:
            raise ValueError(name)
    root = d/'counter'
    shutil.copytree(trial,root,ignore=shutil.ignore_patterns('target'))
    # The native driver starts a fresh worker thread for each go command.
    once(root/'src/search.rs', 'mod scouts;', """mod scouts;
thread_local! {
    static TRIAL: std::cell::Cell<[u64; 7]> = const { std::cell::Cell::new([0; 7]) };
}
pub fn trial_counts() -> [u64; 7] { TRIAL.with(|slot| slot.get()) }""")
    once(root/'src/search.rs','let depth = scouts::budget(b, depth, hash_move, ordinary);',
         """let before = depth;
        let depth = scouts::budget(b, depth, hash_move, ordinary);
        TRIAL.with(|slot| {
            let mut counts = slot.get();
            counts[0] += 1;
            if before >= 4 {
                counts[1] += 1;
                if ordinary && hash_move == 0 { counts[2] += 1; }
                if depth != before {
                    assert_eq!(before,depth+1);
                    counts[(before.min(7)-1) as usize] += 1;
                }
            }
            slot.set(counts);
        });""")
    once(root/'src/bin/uci.rs', 'let elapsed = start.elapsed().as_millis();',
         """println!("info string {:?}", gma_engine::search::trial_counts());
                let elapsed = start.elapsed().as_millis();""")
    env = {**os.environ,'RUSTFLAGS':'-C target-cpu=native'}
    for key in ['CARGO_TARGET_DIR','GMA_NNUE_FILE','GMA_RESIDUAL_FILE']:
        env.pop(key,None)
    subprocess.run(['cargo','build','--locked','--offline','--release','--bin','uci'],
                   cwd=root,env=env,check=True)


def report(d):
    data = json.loads((d/'depth.json').read_text())
    if data['engines'][1]!=digest(d/'trial-uci') or data['positions']!=128:
        raise ValueError('Inputs changed')
    exe = d/'counter/target/release/uci'
    observations = []
    with chess.engine.SimpleEngine.popen_uci(str(exe),timeout=90) as p:
        configure(p)
        for board,r in zip(positions(),data['rows'],strict=True):
            info = p.analyse(board,chess.engine.Limit(depth=7),game=object())
            actual = dict(depth=info['depth'],nodes=info['nodes'],score=str(info['score'].relative),
                          pv=[m.uci() for m in info['pv']])
            if r['fen']!=board.fen() or any(v!=r['pair'][1][k] for k,v in actual.items()):
                raise ValueError('Instrumentation changed search')
            counts = json.loads(info['string'])
            if len(counts)!=7 or not info['nodes']>=counts[0]>=counts[1]>=counts[2]>=sum(counts[3:]):
                raise ValueError(counts)
            observations.append(counts)
    fields = ['visited','depth4_or_more','ordinary_without_hint','cut4','cut5','cut6','cut7_or_more']
    totals = {k:sum(c[i] for c in observations) for i,k in enumerate(fields)}
    return dict(engine=digest(exe),source=digest(d/'depth.json'),totals=totals,
                triggered=sum(sum(r[3:])>0 for r in observations),counts=observations)


if __name__=='__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    parser.add_argument('--build',action='store_true')
    args = parser.parse_args()
    if args.build:
        build(args.directory.resolve())
    else:
        print(json.dumps(report(args.directory.resolve()),indent=2))
