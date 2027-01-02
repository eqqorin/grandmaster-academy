"""Validate inputs, run one requested local match or replay the two archives."""
from argparse import ArgumentParser
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
BOOK = ROOT.parent / 'threats/development.pgn'
SCRIPTS = ROOT.parents[1] / 'scripts'
sys.path.insert(0, str(BOOK.parent))
from archive import archive, check_match, digest, verify

PLAN = 'fcd68f84d8f9cd42ae3ab21b7b0ebbe2c05c79f6cd9317224736b802521e0dcb'
CONFIG = {'external': (96, 8, None, 150), 'default': (104, 24, 12000, None)}


def load(path):
    return json.loads(path.read_text())


def validate(directory, reference):
    if digest(BOOK) != '406d0161a377084c81138f897be02b7ecbccd325afa7a556c183c742b7595a9f':
        raise ValueError('Changed book')
    if digest(ROOT / 'PLAN.md') != PLAN:
        raise ValueError('Changed plan')
    if digest(reference) != load(ROOT.parent / 'passers/verified.json')['sha256']:
        raise ValueError('Changed reference')
    fixed, regular = [load(directory / f'{name}.json') for name in ('fixed', 'regular')]
    baseline, trial = fixed['engines']
    if (regular['engines'] != [baseline, trial] or len({baseline, trial, digest(reference)}) != 3
            or regular['nodes'] != 10000 or regular['checks'] != 1279
            or regular['puzzles'] != digest(ROOT.parents[2] / 'assets/problems.json')):
        raise ValueError('Wrong binaries or tactical suite')
    rows = fixed['rows']
    if (fixed['positions'] != len(rows) or len({r['fen'] for r in rows}) != 128
            or any(not (0 < r['nodes'][1] <= r['nodes'][0]) for r in rows)
            or fixed['nodes'] != list(map(sum, zip(*(r['nodes'] for r in rows))))):
        raise ValueError('Invalid profile')
    return baseline, trial


def play(data, reference, tag):
    offset, pairs, nodes, ms = CONFIG[tag]
    baseline, trial = validate(data, reference)
    clean, candidate = data/'clean-uci', data/'trial-uci'
    if digest(candidate) != trial or digest(clean) != baseline:
        raise ValueError('Build changed after testing')
    log, pgn = [data / f'horizon-{tag}.{ext}' for ext in ('jsonl', 'pgn')]
    if log.exists() or pgn.exists():
        raise FileExistsError('Refusing duplicate run')
    flags = ['--ms', str(ms), '--full-reference'] if ms else ['--nodes', str(nodes)]
    subprocess.run(['taskset', '-c', '6' if ms else '0,1', sys.executable, SCRIPTS / 'gauntlet.py',
                    candidate, reference if ms else clean, '--book', BOOK, '--pairs', str(pairs),
                    '--offset', str(offset), '--jobs', '1' if ms else '2', *flags, '--out', log], check=True)
    games = archive(log, BOOK)
    with pgn.open('x') as f:
        f.write(games)


def replay(data, reference, output):
    baseline, trial = validate(data, reference)
    results = {}
    for tag, (offset, pairs, nodes, ms) in CONFIG.items():
        name = 'horizon-' + tag
        hashes = [trial, digest(reference) if ms else baseline]
        match = check_match(data, output, BOOK, name, hashes, offset, pairs, nodes, ms)
        results[name] = match
        print(name, {k:match[k] for k in ('wins', 'draws', 'losses', 'terminations', 'zero_depth')})
    manifest = output / 'matches.json'
    with manifest.open('x') as f:
        print(json.dumps(results, indent=2), file=f)
    checked = verify(reference, [manifest], [BOOK])
    if checked['games'] != 16 or checked['reference'] != load(ROOT.parent/'passers/verified.json')['reference']:
        raise ValueError('Unexpected opponent or missing games')
    with (output / 'verified.json').open('x') as f:
        print(json.dumps(checked, indent=2), file=f)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('data', type=Path)
    parser.add_argument('reference', type=Path)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--play', choices=CONFIG)
    action.add_argument('--replay', type=Path)
    args = parser.parse_args()
    if args.play:
        play(args.data, args.reference, args.play)
    else:
        replay(args.data, args.reference, args.replay)
