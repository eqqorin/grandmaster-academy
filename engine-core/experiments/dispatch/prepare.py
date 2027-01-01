"""Build scratch-only experiments from the archived emergency variant."""
from hashlib import sha256
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
NAMES = ('spawn', 'worker', 'buffer')


def require(value):
    if not value:
        raise ValueError('Unexpected input or result')


def digest(p):
    return sha256(p.read_bytes()).hexdigest()


def replace(s, a, b):
    require(s.count(a) == 1)
    return s.replace(a, b)


def driver(s, keep):
    s = replace(s, '    struct Job {', '''
    static TIMING: AtomicBool = AtomicBool::new(false);
    struct Job {''')
    s = replace(s, '        let mut current = position(', '''
        TIMING.store(std::env::args().any(|s| s=="--timings"), Ordering::Relaxed);
        let mut current = position(''')
    s = replace(s, '                let history: Vec<_>', '''
                let dispatch = start.elapsed().as_nanos();
                let history: Vec<_>''')
    s = replace(s, '                let result = game.search(', '''
                let entering = start.elapsed().as_nanos();
                let result = game.search(''')
    s = replace(s, '                let elapsed = start.elapsed().as_millis();', '''
                let end = start.elapsed();
                let elapsed = end.as_millis();
                if TIMING.load(Ordering::Relaxed) && result.is_ok() {
                    let [board,table,root] = gma_engine::search::startup_ns();
                    println!("info string startup {dispatch} {entering} {board} {table} {root} {}",end.as_nanos());
                }''')
    if not keep:
        return s
    body = s.split('let worker = thread::spawn(move || {',1)[1].split('                game\n            });',1)[0]
    require('let result = game.search(' in body and 'stdout().flush()' in body)
    start = s.index('    struct Job {')
    end = s.index('    pub fn run()', start)
    s = s[:start] + (HERE/'worker.rs').read_text() + '''
    fn perform(request: Request) -> UciSession {
        let Request {pos,bounds,mut game,start,stop} = request;
        let infinite = bounds.infinite;
    ''' + body + '\n        game\n    }\n\n' + s[end:]
    s = replace(s, 'let mut job: Option<Job> = None;', 'let worker = Worker::new()?;\n        let mut job: Option<Job> = None;')
    s = replace(s, 'game = active.finish(true);', 'game = worker.finish(active, true)?;')
    s = replace(s, 'job = Some(Job::start(', 'job = Some(worker.start(')
    s = replace(s, 'std::mem::take(&mut game),\n                    ));', 'std::mem::take(&mut game),\n                    )?);')
    s = replace(s, '"quit" => return Ok(()),', '"quit" => break,')
    return replace(s, 'active.finish(false);\n        }\n        Ok(())',
                   'worker.finish(active, false)?;\n        }\n        worker.shutdown()')


def buffer(s):
    s = replace(s, '#[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]\n    session:',
                '#[cfg(not(target_arch = "wasm32"))]\n    session:')
    s = replace(s, 'pub struct UciSession {', '''pub struct UciSession {
    #[cfg(not(feature = "uci-hints"))]
    storage: Option<Table>,''')
    s = replace(s, '        #[cfg(feature = "uci-hints")]\n        {\n            let worker = WorkerConfig',
                '        {\n            let worker = WorkerConfig')
    s = replace(s, '        #[cfg(not(feature = "uci-hints"))]\n        search_until(fen, history, depth, ms, nodes, stop)', '')
    s = replace(s, '''    let table = {
        debug_assert!(!worker.shared);
        Table::new()
    };''', '''    let mut session = worker.session;
    #[cfg(not(target_arch = "wasm32"))]
    let table = {
        debug_assert!(!worker.shared);
        #[cfg(feature = "uci-hints")]
        { Table::new() }
        #[cfg(not(feature = "uci-hints"))]
        {
            match session.as_mut().and_then(|g| g.storage.take()) {
                Some(mut t) => { t.reset(); t }
                None => Table::new(),
            }
        }
    };''')
    s = replace(s, '''    #[cfg(all(feature = "uci-hints", not(target_arch = "wasm32")))]
    let mut session = worker.session;''','')
    return replace(s, '            memory.previous = Some(state.table);\n        }\n    }', '''
            memory.previous = Some(state.table);
        }
    }
    #[cfg(all(not(feature = "uci-hints"), not(target_arch = "wasm32")))]
    if let Some(memory) = session {
        memory.storage = Some(state.table);
    }''')


def profile(s):
    s = replace(s, 'pub const ENGINE_ID:', '''
#[cfg(not(target_arch = "wasm32"))]
std::thread_local! {
    static SETUP: std::cell::Cell<[u64; 3]> = const { std::cell::Cell::new([0; 3]) };
}
#[cfg(not(target_arch = "wasm32"))]
pub fn startup_ns() -> [u64; 3] { SETUP.with(std::cell::Cell::get) }

pub const ENGINE_ID:''')
    s = replace(s, '    #[cfg(target_arch = "wasm32")]\n    let table = if worker.shared', '''
    #[cfg(not(target_arch = "wasm32"))]
    let before_table = clock::now();
    #[cfg(target_arch = "wasm32")]
    let table = if worker.shared''')
    s = replace(s, '    let mut state = Search::new(\n        path,', '''
    #[cfg(not(target_arch = "wasm32"))]
    let after_table = clock::now();
    let mut state = Search::new(
        path,''')
    s = replace(s, '    if pv.is_empty() || b.half >= 100 || dead_position(&b) {', '''
    #[cfg(not(target_arch = "wasm32"))]
    {
        let ready = clock::now();
        SETUP.with(|r| r.set([before_table-start,after_table-before_table,ready-after_table]
            .map(|ms| (ms*1e6) as u64)));
    }
    if pv.is_empty() || b.half >= 100 || dead_position(&b) {''')
    return s + '\n' + (HERE/'isolation.rs').read_text()


def prepare(src, work, name):
    require(name in NAMES)
    for path, sha in {
        'src/search.rs':'5fae87c4c4fb3bef008ec10c899b6f61d3621a3296a38b68899bb6f4750e047c',
        'src/bin/uci.rs':'4588da2f9927b682e3c8d318d8e260d3c778239eba7c1b15564848e0db3deffe',
        'src/tt.rs':'25e3ec7da37a1b7fe5dd06971da5eb0dac164829c630cfd1a9adba7c7924eff6',
        'src/search/emergency.rs':'799ba8bb338b7c5f67767c27a8ffc41b8aed7c94bbf11d3f5c2e8cf77ab541c7',
    }.items():
        require(digest(src/path) == sha)
    d = work/name
    d.mkdir()
    for p in ('Cargo.toml','Cargo.lock','build.rs','kpk_gen.rs'):
        shutil.copy2(src/p,d/p)
    for p in ('src','book','net','tests','weights'):
        shutil.copytree(src/p,d/p)
    uci = d/'src/bin/uci.rs'
    uci.write_text(driver(uci.read_text(),name != 'spawn'))
    search = d/'src/search.rs'
    s = search.read_text()
    if name == 'buffer':
        s = buffer(s)
        table = d/'src/tt.rs'
        table.write_text(replace(table.read_text(), 'impl TranspositionTable {','''impl TranspositionTable {
    #[cfg(all(not(target_arch = "wasm32"), not(feature = "uci-hints")))]
    pub(crate) fn reset(&mut self) {
        let Self::Local(slots) = self;
        slots.fill_with(Slot::empty);
    }'''))
    search.write_text(profile(s))
    test = d/'tests/uci.rs'
    test.write_text(test.read_text()+'\n'+(HERE/'protocol.rs').read_text())


if __name__ == '__main__':
    prepare(Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3])
