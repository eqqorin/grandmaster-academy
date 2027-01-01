"""Constant-time logical reset and native time-to-first-iteration instrumentation."""
from pathlib import Path
import sys
from prepare import change, require, digest, FILES, HERE
from tie import policy


def tagged(src):
    return change(src, [
        ('Local(Box<[Slot]>),', 'Local(Box<[Slot]>, u8),'),
        ('''        let Self::Local(slots) = self;
        slots.fill_with(Slot::empty);''', '''        let Self::Local(slots, generation) = self;
        *generation = generation.wrapping_add(1);
        if *generation == 0 {
            // The next tag could alias the oldest live entries.
            slots.fill_with(Slot::empty);
        }'''),
        ('Self::Local((0..COUNT).map(|_| Slot::empty()).collect())',
         'Self::Local((0..COUNT).map(|_| Slot::empty()).collect(), 0)'),
        ('Self::Local(slots) => slots[key as usize & (COUNT - 1)].probe(key),',
         '''Self::Local(slots, generation) => {
                let data = slots[key as usize & (COUNT - 1)].probe(key);
                if (data >> 56) as u8 != *generation {
                    return None;
                }
                data
            }'''),
        ('Self::Local(slots) => slots[key as usize & (COUNT - 1)].store(key, entry.pack()),',
         '''Self::Local(slots, generation) => {
                // Halfmove occupies bits 48..55. Shared WASM still uses pack() directly.
                let data = entry.pack() | (u64::from(*generation) << 56);
                slots[key as usize & (COUNT - 1)].store(key, data);
            }'''),
        ('Self::Local(_) => 64,', 'Self::Local(..) => 64,')
    ])


def timers(src):
    return change(src, [
        ('std::thread_local! {', '''std::thread_local! {
    static FIRST: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };'''),
        ('pub fn startup_ns()', '''pub fn first_ns() -> u64 {
    FIRST.with(std::cell::Cell::get)
}
#[cfg(not(target_arch = "wasm32"))]
pub fn startup_ns()'''),
        ('    let start = clock::now();\n    if max_depth == 0',
         '''    let start = clock::now();
    #[cfg(not(target_arch = "wasm32"))]
    {
        FIRST.with(|v| v.set(0));
        SETUP.with(|v| v.set([0; 3]));
    }
    if max_depth == 0'''),
        ('''            completed = depth;
            score = value;''','''            #[cfg(not(target_arch = "wasm32"))]
            if completed == 0 {
                FIRST.with(|v| v.set(((clock::now() - start) * 1e6) as u64));
            }
            completed = depth;
            score = value;''')
    ])


def driver(src):
    return change(src, [
        ('    static TIMING: AtomicBool', '''    static STAGES: AtomicBool = AtomicBool::new(false);
    static TIMING: AtomicBool'''),
        ('        TIMING.store(', '''        STAGES.store(
            std::env::args().any(|s| s == "--stages"),
            Ordering::Relaxed,
        );
        TIMING.store('''),
        ('        // An infinite search must wait', '''        if STAGES.load(Ordering::Relaxed) && result.is_ok() {
            let [board, table, root] = gma_engine::search::startup_ns();
            let first = gma_engine::search::first_ns();
            println!(
                "info string stages {dispatch} {entering} {board} {table} {root} {first} {ms} {}",
                end.as_nanos()
            );
        }
        // An infinite search must wait''')
    ])


def apply(parent, work):
    root = work / 'trial/src'
    for name, sha in FILES.items():
        require(digest(parent/'src'/name) == sha)
    require('cleared all physical slots' in (work/'red.log').read_text())
    require((root/'tt.rs').read_text() == (parent/'src/tt.rs').read_text()+'\n'+(HERE/'generation.rs').read_text())
    for name in FILES:
        if name != 'tt.rs':
            require(digest(root/name) == FILES[name])
    edits = {
        'tt.rs': tagged((root/'tt.rs').read_text()),
        'tt/slot.rs': change((root/'tt/slot.rs').read_text(), [
            ('if (old >> 32) as u8 > (data >> 32) as u8 {',
             'if old >> 56 == data >> 56 && (old >> 32) as u8 > (data >> 32) as u8 {')]),
        'search.rs': timers((root/'search.rs').read_text()),
        'bin/uci.rs': driver((root/'bin/uci.rs').read_text()),
    }
    for name, text in edits.items():
        (root/name).write_text(text)


def use_policy(work):
    import json
    scores = json.loads((HERE / 'answers.json').read_text())
    total, wins, draws = [scores[k] for k in ('total', 'wins', 'draws')]
    require(total[0] == json.loads((HERE / 'keys.json').read_text())['exercises'])
    keep = total[2] > total[1] and wins[2] >= wins[1] and draws[2] >= draws[1]
    file = work / 'trial/src/search/emergency.rs'
    require(digest(file) == FILES['search/emergency.rs'])
    if keep:
        file.write_text(policy(file.read_text()))
    return keep


if __name__ == '__main__':
    if sys.argv[1] == '--select':
        print(use_policy(Path(sys.argv[2])))
    else:
        apply(*map(Path, sys.argv[1:]))
