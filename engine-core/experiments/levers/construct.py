"""Build isolated search variants. Tests can also run against inert controls."""
import sys
from pathlib import Path
import shutil

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'dispatch'))
from prepare import digest, replace, require

def make(parent, scratch, variant):
    require(variant in ('red','rescue','break','both'))
    dst = scratch/variant
    dst.mkdir()
    for key in ('Cargo.toml','Cargo.lock','build.rs','kpk_gen.rs','src','book','tests','net','weights'):
        src = parent/key
        (shutil.copytree if src.is_dir() else shutil.copyfile)(src, dst/key)
    path = dst/'src'
    for f,sha in {
        'search.rs': '73a63b1043045b222d15869d4bae14d0fbe2b64c6351914b99eee32ed257d67b',
        'movegen.rs': 'f52f7beee32765cee80e5b9908904fced8dd12a8c39c4fd785e6d979422f6382',
        'escapes.rs': '182180913151593ce4513e03a62b5dd1ee06e37c4a04cf71931f106b535744e1'
    }.items():
        require(digest(path/f)==sha)
    if variant != 'rescue':
        p = path/'movegen.rs'
        p.write_text(replace(p.read_text(), 'static PAWNS:', 'pub(crate) static PAWNS:'))
        p = path/'search.rs'
        s = replace(p.read_text(), 'mod lifts;', 'mod breaks;\nmod lifts;')
        s = replace(s, '            } else if frame.killers[0] == code {',
                    '''            } else if breaks::undermines(b, mv) {
                305_000
            } else if frame.killers[0] == code {''')
        p.write_text(replace(s, '310_000 | 320_000', '305_000 | 310_000 | 320_000'))
        breaks = (HERE/'breaks.rs').read_text()
        if variant == 'red':
            breaks = "use super::*;\nfn stub() -> bool {false}\npub(super) fn undermines(_: &Board, _: Move) -> bool {stub()}\n" + breaks[breaks.index('#[cfg(test)]'):]
        (path/'search/breaks.rs').write_text(breaks)
    if variant != 'break':
        p = path/'escapes.rs'
        s = p.read_text().rstrip()
        require(s.endswith('}'))
        s = s[:-1] + '\n' + (HERE/'rescue.tests').read_text() + '}\n'
        if variant != 'red':
            s = replace(s,'    all: u64,','    all: u64,\n    twice: u64,')
            s = replace(s,'            for (kind, &set) in pieces.iter().enumerate().take(Q + 1).skip(N) {',
                        '''            // Count both pawn directions separately and include king defense.
            let front = if c == 0 { pieces[P] << 8 } else { pieces[P] >> 8 };
            let left = (front & 0xfefe_fefe_fefe_fefe) >> 1;
            let right = (front & 0x7f7f_7f7f_7f7f_7f7f) << 1;
            let king = pieces[K].trailing_zeros() as usize;
            coverage.0[c].twice = (left & right) | (pawns[c] & attacks(K, king, 0));
            for (kind, &set) in pieces.iter().enumerate().take(Q + 1).skip(N) {''')
            s = replace(s, '                    coverage.add(c, kind, attacks(kind, pop(&mut units), occ));',
                        '''                    let mask = attacks(kind, pop(&mut units), occ);
                    coverage.0[c].twice |= coverage.0[c].all & mask;
                    coverage.add(c, kind, mask);''')
            s = replace(s, '''        Self {
            from: map.targets(b, b.side),''',
                        '''        // Pure ordering signal. Do not penalize these squares in static evaluation.
        let men = &b.pieces[b.side];
        let overloaded = map.0[1 - b.side].twice
            & !map.0[b.side].twice
            & (men[N] | men[B] | men[R] | men[Q]);
        Self {
            from: map.targets(b, b.side) | overloaded,''')
        p.write_text(s)


if __name__ == '__main__':
    make(Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3])
