"""Compare two exact emergency selectors without exposing any answer to the engine."""
from pathlib import Path
import sys
from prepare import HERE, copy, change


def policy(text):
    return change(text, [
        ('    let mut best_score = i32::MIN;', '''    let mut best_score = i32::MIN;
    let mut best_static = i32::MIN;'''),
        ('''            if score > best_score {
                best = Some(mv);
                best_score = score;
            }''', '''            if score >= best_score {
                // The child is from the opponent's point of view. No table lookup,
                // allocation, recursive search or node credit for the tie break.
                let positional = -crate::eval::evaluate(b);
                if score > best_score || positional > best_static {
                    best = Some(mv);
                    best_score = score;
                    best_static = positional;
                }
            }''')
    ])


def scanner(base, dest):
    copy(base, dest)
    root = dest/'src'
    original = (root/'search/emergency.rs').read_text()
    # Use the previous implementation verbatim in a separate namespace.
    before = original[:original.index('// Scratch harness only.')].replace('first_legal, ', '')
    (root/'search/original.rs').write_text(before)
    after = policy(original).replace('first_legal, ', '')
    after = change(after, [('first_legal(&mut b)', 'super::original::select(&mut b)')])
    (root/'search/emergency.rs').write_text(after)
    grid = HERE.parent/'dispatch'
    reader = (grid/'grid.rs').read_text().replace('first_legal, ', 'original, ')
    reader = change(reader, [('encode(first_legal(&mut b)', 'encode(original::select(&mut b)')])
    (root/'search/grid.rs').write_text(reader)
    (root/'bin/scan.rs').write_text((grid/'scan.rs').read_text())
    with (root/'search.rs').open('a') as f:
        print('\nmod original;\npub mod grid;', file=f)


if __name__ == '__main__':
    scanner(*map(Path, sys.argv[1:]))
