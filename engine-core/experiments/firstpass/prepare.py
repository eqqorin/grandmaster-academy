"""Materialize a scratch-only trial from the exact private speed build."""
from pathlib import Path
import sys
import shutil
from hashlib import sha256

HERE = Path(__file__).resolve().parent
FILES = {
    'tt.rs': '667c7fcbf99fa9c4190e2060093e7a2778a3fe30123cd3c5635f25902ea7a19e',
    'tt/slot.rs': '987862923504e0d860fa48632dfa610c411d0248d979f3e69a75d5b67a6a7acc',
    'search.rs': '73a63b1043045b222d15869d4bae14d0fbe2b64c6351914b99eee32ed257d67b',
    'search/emergency.rs': '799ba8bb338b7c5f67767c27a8ffc41b8aed7c94bbf11d3f5c2e8cf77ab541c7',
    'bin/uci.rs': 'f59631595dc0eb8c1fc6fc04ac0bca2a3de61982d3a2c0c7752612b4b0b9ce8a',
    'movegen.rs': '3ec19d3b4e925e875ff84ce4be7ce7a0fe69b4668d3edaa85c2ec7ed63e16104'
}


def require(ok):
    if not ok:
        raise ValueError('Experiment input or validation changed')


def digest(file):
    return sha256(file.read_bytes()).hexdigest()


def change(text, edits):
    for old, new in edits:
        require(text.count(old) == 1)
        text = text.replace(old, new)
    return text


def copy(base, dest):
    for name, expected in FILES.items():
        require(digest(base/'src'/name) == expected)
    dest.mkdir()
    for f in ('Cargo.lock', 'Cargo.toml', 'build.rs', 'kpk_gen.rs'):
        shutil.copyfile(base/f, dest/f)
    for d in ('src', 'book', 'tests', 'net', 'weights'):
        shutil.copytree(base/d, dest/d)


if __name__ == '__main__':
    base, dest = map(Path, sys.argv[1:])
    copy(base, dest)
    with (dest/'src/tt.rs').open('a') as f:
        print(file=f)
        f.write((HERE/'generation.rs').read_text())
