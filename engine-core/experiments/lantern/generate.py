"""Select only unique captures from a new seven-piece material class."""
from pathlib import Path
from subprocess import run
import sys

old=Path(__file__).resolve().parent.parent/'invasion'
output=Path(sys.argv[1])
output.mkdir()
s=(old/'grid.rs').read_text()
for before,after in [
    ('(0, B), (0, P), (1, K), (1, R)', '(0, R), (0, P), (1, K), (1, Q)'),
    ('|| child.in_check() || b.occ[1] & (1 << mv.to) != 0', '|| b.occ[1] & (1 << mv.to) == 0'),
    ('    if finish(b) {', '''    let mut captures = 0;
    let multiple = some(b, |mv, _| {
        captures += usize::from(b.occ[1] & (1 << mv.to) != 0);
        captures >= 2
    });
    if !multiple || finish(b) {''')]:
    if s.count(before)!=1:raise ValueError(before)
    s=s.replace(before,after)
(output/'grid.rs').write_text(s)
(output/'grid.sh').write_bytes((old/'grid.sh').read_bytes())
run(['bash',output/'grid.sh',output/'out'],check=True)
