"""Patch a new isolated control tree only."""
from pathlib import Path
import sys

p=Path(sys.argv[1]).resolve()
if not p.is_relative_to(Path('engine-core/data').resolve()):raise ValueError(p)
src=p/'src/search.rs'
s=src.read_text()
if any(k in s for k in ['mod interior;', 'mod captures;', 'quiet_mate_at_frontier']):
    raise ValueError('Use an unmodified control tree')
anchor='let normal = REDUCTIONS[depth as usize][legal.min(255)];'
if s.count(anchor)!=1 or s.count('mod emergency;')!=1:raise ValueError('Wrong control')
s=s.replace('mod emergency;', 'mod emergency;\nmod interior;').replace(anchor,anchor+'''
                    let normal = interior::adjusted(
                        normal, ply, depth, legal, candidate.priority,
                        pv_node && self.null_floor.is_none()
                            && alpha.abs() < MATE_BOUND && beta.abs() < MATE_BOUND,
                    );''')
with (p/'src/search/interior.rs').open('xb') as f:
    f.write(Path(__file__).with_name('interior.rs').read_bytes())
src.write_text(s)
