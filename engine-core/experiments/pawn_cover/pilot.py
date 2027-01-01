"""Instrument a disposable copy of the pre-change engine. Nothing ships from it."""
import json
import os
from pathlib import Path
import subprocess
import sys

import chess.engine
from reference import root, configure, result, HERE, CORE

# Only for this one diagnosis, the root has a single two-step pawn push
# directly in front of its king. Each intervention runs in a new process.
KNOBS = dict(original=0, root_full=1, replies_full=2, both_full=3,
             replies_unpruned=4, full_unpruned=7, extra_one=8, extra_two=16,
             extra_one_full=9, extra_two_full=17, reduce_replies_less=32,
             captures_first=64, full_scout=128, replies_pv=256,
             extend_sacrifice=512, extend_chased=1024)


def build(parent, work):
    tree = work / 'src'
    tree.mkdir(parents=True, exist_ok=True)
    archive = subprocess.check_output(['git', 'archive', parent, '--', 'src', 'Cargo.toml',
                                       'Cargo.lock', 'kpk_gen.rs', 'build.rs', 'weights', 'net',
                                       'book'], cwd=CORE)
    subprocess.run(['tar', '-xf', '-'], input=archive, cwd=tree, check=True)
    path = tree / 'src/search.rs'
    data = path.read_text()
    def change(old, new):
        nonlocal data
        if data.count(old) != 1:
            raise ValueError(old)
        data = data.replace(old, new)
    change('mod back_rank;', '''
mod back_rank;
static TEST: LazyLock<u32> = LazyLock::new(|| std::env::var("COVER_TEST").ok()
    .and_then(|s| s.parse().ok()).unwrap_or_default());
static TRACE: LazyLock<bool> = LazyLock::new(|| std::env::var_os("COVER_TRACE").is_some());
''')
    change('let selective = !pv_node', '''
        let response = ply == 1 && b.pieces[1][P] & (1u64 << 38) != 0;
        let selective = !(response && *TEST & 4 != 0) && !pv_node''')
    change('let priority = if ply == 0 && mv.promote == Q','''let priority = if ply == 1
                && b.pieces[1][P] & (1u64 << 38) != 0 && mv.to == 38 && *TEST & 64 != 0 {
                    1_100_001
                } else if ply == 0 && mv.promote == Q''')
    change('let pin = candidate.quiet()', '''let advance = ply == 0 && mv.kind == P && mv.from == 54 && mv.to == 38;
            let trace = *TRACE && (response || advance) && depth >= 4;
            let pin = candidate.quiet()''')
    change('let extra = if pin || outside', '''let extra = if advance {
                ((*TEST >> 3) & 3) as u8
            } else if response && ((mv.to == 38 && *TEST & 512 != 0)
                    || (mv.from == 29 && *TEST & 1024 != 0)) {
                1
            } else if pin || outside''')
    change('let result = (|| {\n                if legal == 1 {', '''let start = self.nodes;
            let mut reduction = 0;
            let mut retry = false;
            let mut exact = false;
            let result = (|| {
                if legal == 1 || (response && *TEST & 256 != 0) || (advance && *TEST & 128 != 0) {''')
    change('let mut value = -self.negamax(b, next - reduce,', '''let reduce = if (advance && *TEST & 1 != 0) || (response && *TEST & 2 != 0) {
                    0
                } else if response && *TEST & 32 != 0 {
                    reduce.saturating_sub(1)
                } else { reduce };
                reduction = reduce;
                let mut value = -self.negamax(b, next - reduce,''')
    change('// A reduced fail-high must survive', 'retry = true; // A reduced fail-high must survive')
    change('if value > alpha && value < beta {', 'if value > alpha && value < beta { exact = true;')
    change('let score = result?;', '''let score = result?;
            if trace {
                println!("info string trace {ply} {depth} {legal} {} {} {alpha} {beta} {reduction} {} {} {score} {} {}",mv.from,mv.to,u8::from(retry),u8::from(exact),self.nodes-start,self.nodes);
            }''')
    path.write_text(data)
    subprocess.run(['cargo','build','--locked','--release','--bin','uci'], check=True,
                   env=dict(os.environ,CARGO_TARGET_DIR=str(work / 'target')),cwd=tree)
    return work / 'target/release/uci'


def probe(binary, modes, budgets):
    rows = []
    for name, mode in modes.items():
        with chess.engine.SimpleEngine.popen_uci(str(binary),timeout=120,
                                                  env=dict(os.environ,COVER_TEST=str(mode))) as e:
            configure(e)
            steps = [result(e,root(),budget) for budget in budgets]
            print(name, ' '.join(r['san'] + '/' + str(r['depth']) for r in steps), flush=True)
            rows.append(dict(name=name, mode=mode, results=steps))
    return dict(budgets=budgets,rows=rows)


def trace(binary):
    b = root()
    moves = ' '.join(m.uci() for m in b.move_stack)
    records = []
    with subprocess.Popen([str(binary)], text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          env=dict(os.environ,COVER_TEST='0',COVER_TRACE='1')) as proc:
        proc.stdin.write('uci\nisready\nucinewgame\nposition startpos moves '+moves+'\ngo nodes 89792\n')
        proc.stdin.flush()
        for line in proc.stdout:
            if line.startswith('bestmove'):
                if line.strip() != 'bestmove g7g5':
                    raise ValueError(line)
                break
            if line.startswith('info string trace'):
                ply,d,index,a,c,alpha,beta,reduce,retry,exact,score,cost,total = map(int,line.split()[3:])
                records.append([ply,d,index,chess.Move(a,c).uci(),alpha,beta,reduce,retry,exact,score,cost,total])
        proc.stdin.write('quit\n')
        proc.stdin.flush()
    if proc.returncode or not records:
        raise ValueError('Missing trace')
    return dict(fields='ply depth order move alpha beta reduction full_depth_retry wide_retry score cost total'.split(),
                records=records)


if __name__=='__main__':
    engine = build(sys.argv[1],Path(sys.argv[2]).resolve())
    (HERE/'trace.json').write_text(json.dumps(trace(engine),separators=(',',':'))+'\n')
    data = probe(engine, KNOBS,[10000,50000,89792,100000,200000])
    (HERE/'pilot.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
