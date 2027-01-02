"""Apply the quiet threat experiment only to an isolated integrated build."""
from pathlib import Path
import sys

here=Path(__file__).resolve().parent
p=Path(sys.argv[1])
assert p.resolve().is_relative_to((here.parents[1]/'data').resolve())
f=p/'src/search.rs'
s=f.read_text()
def replace(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b)
replace('mod emergency;','mod emergency;\nmod invasion;')
key='self.history[b.side][code as usize] + bonus'
replace(key,'''let attack = if invasion::attacks_cover(b, mv) {
                    invasion::BONUS
                } else {
                    0
                };
                self.history[b.side][code as usize] + bonus + attack''')
replace('            let trim = selective', '''            // History is bounded by 16,384 and the optional reply bonus by 8,000.
            // Neither ordinary moves nor killers can enter this priority band.
            let attack = candidate.quiet && (50_000..110_000).contains(&candidate.priority);
            let trim = selective
                && !attack''')
replace('let normal = REDUCTIONS[depth as usize][legal.min(255)];',
        '''let normal = REDUCTIONS[depth as usize][legal.min(255)]
                        .saturating_sub(u8::from(attack));''')
with (p/'src/search/invasion.rs').open('xb') as w:
    w.write((here/'invasion.rs').read_bytes())
f.write_text(s)
