"""Rebuild the two planned paired-game summaries and replay with the original reference."""
from argparse import ArgumentParser
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
PREVIOUS = HERE.parent / 'threats'
sys.path.insert(0, str(PREVIOUS))
from archive import check_match
from gauntlet import BOOK, digest
from research_openings import exclude
from verify_reference import verify


def write(directory, name, data):
    with (directory/name).open('x') as stream:
        print(json.dumps(data, indent=2, allow_nan=False), file=stream)


def audit(data, dest, reference, trial=None, default=None):
    book = PREVIOUS / 'development.pgn'
    original = json.loads((PREVIOUS/'verified.json').read_text())
    other = exclude([BOOK, HERE.parent/'expansion/development.pgn', HERE.parent/'forks/development.pgn'])
    points = exclude([book])
    if (len(points) != 256 or points & other
            or digest(book) != '406d0161a377084c81138f897be02b7ecbccd325afa7a556c183c742b7595a9f'
            or digest(HERE/'PLAN.md') != 'f55b445dcc4441ecb848f7dd634bc2d2ed373937355b66275680d3458a67c179'
            or digest(reference) != original['sha256']):
        raise ValueError("Unexpected reference, book, plan or overlapping starts")
    external, internal = 'passers-external', 'passers-default'
    if trial and default:
        a, b = digest(trial), digest(default)
    elif not trial and not default:
        a, b = json.loads((HERE/'matches.json').read_text())[internal]['hashes']
    else:
        raise ValueError("Provide both local build paths for new results")
    if len({a, b, digest(reference)}) != 3:
        raise ValueError("Duplicate binaries")
    matches = {
        external: check_match(data, dest, book, external, [a, digest(reference)], 68, 8, None, 150),
        internal: check_match(data, dest, book, internal, [a,b], 76, 20, 12000, None)
    }
    write(dest, 'matches.json', matches)
    replay = verify(reference, [dest/'matches.json'], [book])
    if replay['reference'] != original['reference'] or replay['games'] != 16:
        raise ValueError("Wrong reference settings or game count")
    write(dest, 'verified.json', replay)
    for tag, record in matches.items():
        print(tag, {k:record[k] for k in ('wins','draws','losses','turns','zero_nodes','zero_depth')})


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('data',type=Path)
    p.add_argument('dest',type=Path)
    for flag in ['reference','trial','default']:
        p.add_argument('--'+flag,type=Path,required=flag=='reference')
    audit(**vars(p.parse_args()))
