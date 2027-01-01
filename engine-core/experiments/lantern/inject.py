"""Apply only to an isolated frozen control."""
from pathlib import Path
import sys

folder=Path(sys.argv[1]).resolve()
assert folder.is_relative_to(Path('engine-core/data').resolve())
src=folder/'src/search.rs'
s=src.read_text()
assert 'mod captures;' not in s and 'quiet_mate_at_frontier' not in s


def put(old,new):
    global s
    assert s.count(old)==1,old
    s=s.replace(old,new)


put('mod emergency;', 'mod captures;\nmod emergency;')
put('    frames: Vec<Frame>,','    captures: captures::Captures,\n    frames: Vec<Frame>,')
put('            history: Box::new([[0; 4096]; 2]),',
    '            captures: Default::default(),\n            history: Box::new([[0; 4096]; 2]),')
put('band + exchange * 32 + (v * 8 + K - mv.kind) as i32',
    'band + exchange * 32 + (v * 8 + K - mv.kind) as i32 + self.captures.priority(b.side, mv, v)')
put('        self.frames[ply].quiets.clear();','''        self.frames[ply].quiets.clear();
        let train = self.null_floor.is_none() && !check && beta.abs() < MATE_BOUND;
        let mut failed_captures = [0u16; 32];
        let mut tried = 0usize;''')
put('''                if candidate.quiet {
                    self.cutoff(b.side, ply, mv, depth);
                }''','''                if candidate.quiet {
                    self.cutoff(b.side, ply, mv, depth);
                } else if train {
                    if let Some(k) = captures::key(b, mv) {
                        self.captures.reward(k, &failed_captures[..tried], depth);
                    }
                }''')
put('''                self.frames[ply].quiets.push(mv.code());
            }''','''                self.frames[ply].quiets.push(mv.code());
            } else if train && tried < failed_captures.len() {
                if let Some(k) = captures::key(b, mv) {
                    failed_captures[tried] = k;
                    tried += 1;
                }
            }''')
with (folder/'src/search/captures.rs').open('xb') as out:
    out.write(Path(__file__).with_name('captures.rs').read_bytes())
src.write_text(s)
