"""Copy only the defending crate inputs. Run the regression before modifying search."""
import json
from hashlib import sha256
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
BASE = '73a63b1043045b222d15869d4bae14d0fbe2b64c6351914b99eee32ed257d67b'


def require(value):
    if not value:
        raise ValueError("Invalid experiment input or result")


def digest(file):
    return sha256(file.read_bytes()).hexdigest()


def once(code, a, b):
    require(code.count(a) == 1)
    return code.replace(a, b)


def regression(code):
    needle = "    fn fresh() -> Search<'static> {"
    return once(code, needle, (HERE / 'regression.rs').read_text() + '\n' + needle)


def make(base, out, mode):
    require(digest(base / 'src/search.rs') == BASE)
    s = regression((base / 'src/search.rs').read_text())
    file = out / 'src/search.rs'
    if mode == '--test':
        out.mkdir()
        for f in ('Cargo.toml', 'Cargo.lock', 'build.rs', 'kpk_gen.rs'):
            shutil.copyfile(base / f, out / f)
        for d in ('book', 'net', 'src', 'tests', 'weights'):
            shutil.copytree(base / d, out / d)
        file.write_text(s)
        return
    require(mode == '--apply' and file.read_text() == s)
    require(digest(HERE / 'tree.rs') == json.loads((HERE / 'training.json').read_text())['weights'])
    for source in ('geometry', 'tree', 'conversion'):
        shutil.copyfile(HERE / (source + '.rs'), out / 'src/search' / (source + '.rs'))
    s = once(s, 'mod lifts;', 'mod lifts;\npub mod conversion;')
    s = once(s, '                let base = self.evaluator.search_score(b) + bonus;',
             '''                let base = self.evaluator.search_score(b) + bonus;
                let base = conversion::adjust(b, base);''')
    file.write_text(s)
    probe = out / 'src/bin/eval_probe.rs'
    probe.write_text(once(probe.read_text(), 'let base = evaluator.search_score(&b);',
                          'let base = gma_engine::search::conversion::adjust(&b, evaluator.search_score(&b));'))


if __name__ == '__main__':
    make(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3])
