"""Compare isolated builds with a verified offline reference and replay both match logs."""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
BOOK = ROOT.parent / 'quiescence/development.pgn'
SCRIPTS = ROOT.parents[1] / 'scripts'
sys.path.insert(0, str(ROOT.parent/'threats'))
from archive import archive, check_match, digest, verify

CONFIG = {'external': (0, 8, None, 150), 'default': (8, 24, 12000, None)}


def load(path):
    return json.loads(path.read_text())


def validate(directory, reference):
    if digest(BOOK) != '3c2be4624c3a2c21da293e524eb452400493ee84afd5f7e109e2b0bfea753e17':
        raise ValueError('Changed book')
    evidence = load(directory/'diagnostic.json')
    baseline, trial, teacher = evidence['engines']
    expected = load(ROOT.parent/'quiescence/verified.json')['reference']
    if (len(set(evidence['engines'])) != 3 or evidence['reference'] != expected or digest(reference) != teacher
            or len(evidence['cases']) != 15 or sum(len(r['delta']) for r in evidence['cases']) != 18):
        raise ValueError('Changed engines or missing cases')
    fixtures = load(directory/'contexts.json')
    if len(fixtures) != 15 or {r['fen'] for r in fixtures} != {r['fen'] for r in evidence['cases']}:
        raise ValueError('Unmatched JS and native input sets')
    for n in (10000, 20000):
        data = load(directory/f'test-{n}.json')
        if (data['engines'] != [baseline, trial] or data['nodes'] != n or data['checks'] != 1279
                or data['puzzles'] != digest(ROOT.parents[2]/'assets/problems.json')):
            raise ValueError('Wrong tactical suite')
    return baseline, trial


def play(data, reference, tag):
    offset, pairs, nodes, ms = CONFIG[tag]
    baseline, trial = validate(data, reference)
    clean, candidate = data/'clean-uci', data/'trial-uci'
    if digest(candidate) != trial or digest(clean) != baseline:
        raise ValueError('Build changed after testing')
    log, pgn = [data / f'context-{tag}.{ext}' for ext in ('jsonl', 'pgn')]
    if log.exists() or pgn.exists():
        raise FileExistsError('Refusing duplicate run')
    cores = sorted(os.sched_getaffinity(0))
    if len(cores) < 2:
        raise ValueError('Expected two or more available CPUs')
    assigned = str(cores[-1]) if ms else ','.join(map(str, cores[:2]))
    print('using CPUs', assigned, flush=True)
    flags = ['--ms', str(ms), '--full-reference'] if ms else ['--nodes', str(nodes)]
    subprocess.run(['taskset', '-c', assigned, sys.executable, SCRIPTS / 'gauntlet.py',
                    candidate, reference if ms else clean, '--book', BOOK, '--pairs', str(pairs),
                    '--offset', str(offset), '--jobs', '1' if ms else '2', *flags, '--out', log], check=True)
    games = archive(log, BOOK)
    with pgn.open('x') as f:
        f.write(games)


def replay(data, reference, output):
    baseline, trial = validate(data, reference)
    results = {}
    for tag, (offset, pairs, nodes, ms) in CONFIG.items():
        name = 'context-' + tag
        hashes = [trial, digest(reference) if ms else baseline]
        match = check_match(data, output, BOOK, name, hashes, offset, pairs, nodes, ms)
        results[name] = match
        print(name, {k:match[k] for k in ('wins', 'draws', 'losses', 'terminations', 'zero_depth')})
    manifest = output / 'matches.json'
    with manifest.open('x') as f:
        print(json.dumps(results, indent=2), file=f)
    checked = verify(reference, [manifest], [BOOK])
    if checked['games'] != 16 or checked['reference'] != load(ROOT.parent/'quiescence/verified.json')['reference']:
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
