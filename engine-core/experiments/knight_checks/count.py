"""Count actual candidate emissions in the 13-root benchmark, independent of timing."""
from contextlib import ExitStack
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

import chess.engine

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]
sys.path.insert(0, str(HERE.parent / 'forcing'))
from bench import positions, configure, signature, digest


def patch(path, old, new):
    data = path.read_text()
    if data.count(old) != 1:
        raise ValueError('Profile point no longer unique', path)
    path.write_text(data.replace(old, new))


def instrument(work):
    for name in ('Cargo.toml', 'Cargo.lock', 'build.rs', 'kpk_gen.rs'):
        shutil.copy2(CORE / name, work)
    for name in ('src', 'weights', 'net', 'book'):
        shutil.copytree(CORE / name, work / name)
    src = work / 'src'
    # Run the original complete traversal alongside the real early exit. Neither
    # timing nor an instrumented executable is used to play a game.
    patch(src / 'movegen.rs', 'self.find_pseudo(false, |mv| {', '''
        let mut visited = 0;
        let found = self.find_pseudo(false, |mv| {
            visited += 1;''')
    patch(src / 'movegen.rs', '''!child.checked(self.side)
        })''', '''!child.checked(self.side)
        });
        let mut full = 0;
        self.generate(false, |_| full += 1);
        assert!(visited <= full && (found.is_some() || visited == full));
        for (count, n) in crate::COUNTS.iter().zip([1, visited, full]) {
            count.fetch_add(n, std::sync::atomic::Ordering::Relaxed);
        }
        found''')
    with (src / 'lib.rs').open('a') as out:
        out.write('''
use std::sync::atomic::AtomicUsize;
pub static COUNTS: [AtomicUsize; 3] = [const { AtomicUsize::new(0) }; 3];
''')
    patch(src / 'bin/uci.rs', 'println!("bestmove {}",', '''
                    let row = gma_engine::COUNTS.each_ref().map(|n| n.swap(0, Ordering::Relaxed));
                    std::fs::write("candidate_counts.json", format!("{row:?}")).expect("profile");
                    println!("bestmove {}",''')
    subprocess.run(['cargo', 'build', '--locked', '--release', '--bin', 'uci'],
                   cwd=work, env=dict(os.environ, CARGO_TARGET_DIR=str(work / 'target')), check=True)
    return work / 'target/release/uci'


def measure(binary):
    rows = []
    with TemporaryDirectory() as folder, ExitStack() as stack:
        work = Path(folder)
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path), cwd=work))
                   for path in (binary, instrument(work))]
        for engine in engines:
            configure(engine)
        for b in positions():
            a, c = [signature(engine, b, 60000) for engine in engines]
            if a != c:
                raise ValueError('Profile affected the results')
            calls, visited, full = json.loads((work / 'candidate_counts.json').read_text())
            rows.append(dict(fen=b.fen(), calls=calls, visited=visited, full=full))
    totals = {k: sum(r[k] for r in rows) for k in ('calls', 'visited', 'full')}
    return dict(sha256=digest(binary), nodes_per_position=60000, totals=totals, rows=rows)


if __name__ == '__main__':
    print(json.dumps(measure(Path(sys.argv[1]).resolve()), indent=2))
