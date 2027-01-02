"""Materialize a single isolated crate. Never modify the parent."""
import shutil
import sys
from pathlib import Path

from corpus import HERE, digest, load, require


def once(text, old, new):
    require(text.count(old) == 1)
    return text.replace(old, new)


def build(old, work):
    require(digest(old / 'src/eval.rs') == '71605171c9cd7d749ff1e8a341e6e3f9eea541660f714ebdfbd281d5cc3a391b')
    fit = load(HERE / 'fit.json')
    require(digest(HERE / 'weights.rs') == fit['sha256'])
    path = work / 'trial'
    path.mkdir()
    for f in ('Cargo.toml', 'Cargo.lock', 'build.rs', 'kpk_gen.rs'):
        shutil.copyfile(old / f, path / f)
    for d in ('book', 'net', 'src', 'tests', 'weights'):
        shutil.copytree(old / d, path / d)
    for f in ('network.rs', 'weights.rs'):
        shutil.copyfile(HERE / f, path / 'src/eval' / f)
    source = path / 'src/eval.rs'
    s = once(source.read_text(), 'pub mod pressure;', 'pub mod pressure;\nmod network;')
    s = once(s, '    valid: bool,', '''    valid: bool,
    kings: [u8; 2],
    correction: i16,''')
    s = once(s, '                valid: true,', '''                valid: true,
                kings: [0; 2],
                correction: 0,''')
    s = once(s, '            return (base + threats.score(b)).clamp(-28000, 28000);',
             '''            let mut value = base + threats.score(b);
            if phase >= 6 && (b.pieces[0][P] | b.pieces[1][P]).count_ones() >= 6 {
                let kings = network::kings(b);
                if entry.kings != kings {
                    entry.kings = kings;
                    entry.correction = network::forward(b) as i16;
                }
                value += sign(b.side) * i32::from(entry.correction);
            }
            return value.clamp(-28000, 28000);''')
    source.write_text(s + '\n' + (HERE / 'tests.rs').read_text())


if __name__ == '__main__':
    build(*map(Path, sys.argv[1:]))
