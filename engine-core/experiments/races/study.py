"""Create a small new synthetic book, reject earlier development positions, play and verify."""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
import subprocess
import sys

import chess.pgn

ROOT = Path(__file__).resolve().parent
SCRIPTS = ROOT.parents[1] / 'scripts'
sys.path.insert(0, str(ROOT.parent/'threats'))
from archive import archive, check_match, digest, verify
from gauntlet import BOOK, suite
from research_openings import build, exclude

CONFIG = {'external': (0, 8, None, 150), 'default': (8, 24, 12000, None)}
PRIOR = [ROOT.parent/d/'development.pgn' for d in ('expansion','forks','threats','quiescence')]


def load(path):
    return json.loads(path.read_text())


def validate(directory, reference):
    path=directory/'development.pgn'
    positions=exclude([path])
    if (len(positions)!=64 or positions & exclude([BOOK,*PRIOR]) or len(suite(0,32,path))!=32):
        raise ValueError('Wrong or overlapping book')
    teacher=digest(reference)
    with path.open() as stream:
        for i in range(32):
            game=chess.pgn.read_game(stream)
            if (not game or game.errors or int(game.headers['Round'])!=i+1
                    or game.headers['TeacherSHA256']!=teacher or game.headers['Seed']!='865011'):
                raise ValueError('Opening provenance')
        if chess.pgn.read_game(stream):
            raise ValueError('Extra opening')
    baseline,trial=load(directory/'test-10000.json')['engines']
    for n in (10000,20000):
        result=load(directory/f'test-{n}.json')
        if (result['nodes']!=n or result['checks']!=1279 or result['engines']!=[baseline,trial]
                or result['puzzles']!=digest(ROOT.parents[2]/'assets/problems.json')):
            raise ValueError('Different tactical suite')
    if (len({baseline,trial,digest(reference)})!=3
            or load(directory/'positions.json')['engines']!=[baseline,trial]):
        raise ValueError('Build record')
    return baseline,trial


def play(data, reference, tag):
    book = data/'development.pgn'
    offset, pairs, nodes, ms = CONFIG[tag]
    baseline, trial = validate(data, reference)
    clean, candidate = data/'clean-uci', data/'trial-uci'
    if digest(candidate) != trial or digest(clean) != baseline:
        raise ValueError('Build changed after testing')
    log, pgn = [data / f'race-{tag}.{ext}' for ext in ('jsonl', 'pgn')]
    if log.exists() or pgn.exists():
        raise FileExistsError('Refusing duplicate run')
    cores = sorted(os.sched_getaffinity(0))
    if len(cores) < 2:
        raise ValueError('Expected two or more available CPUs')
    assigned = str(cores[-1]) if ms else ','.join(map(str, cores[:2]))
    print('using CPUs', assigned, flush=True)
    flags = ['--ms', str(ms), '--full-reference'] if ms else ['--nodes', str(nodes)]
    subprocess.run(['taskset', '-c', assigned, sys.executable, SCRIPTS / 'gauntlet.py',
                    candidate, reference if ms else clean, '--book', book, '--pairs', str(pairs),
                    '--offset', str(offset), '--jobs', '1' if ms else '2', *flags, '--out', log], check=True)
    games = archive(log, book)
    with pgn.open('x') as f:
        f.write(games)


def replay(data, reference, output):
    baseline, trial = validate(data, reference)
    book = data/'development.pgn'
    results = {}
    for tag, (offset, pairs, nodes, ms) in CONFIG.items():
        name = 'race-' + tag
        hashes = [trial, digest(reference) if ms else baseline]
        match = check_match(data, output, book, name, hashes, offset, pairs, nodes, ms)
        results[name] = match
        print(name, {k:match[k] for k in ('wins', 'draws', 'losses', 'terminations', 'zero_depth')})
    manifest = output / 'matches.json'
    with manifest.open('x') as f:
        print(json.dumps(results, indent=2), file=f)
    checked = verify(reference, [manifest], [book])
    if checked['games'] != 16 or checked['reference'] != load(ROOT.parent/'quiescence/verified.json')['reference']:
        raise ValueError('Unexpected opponent or missing games')
    with (output / 'verified.json').open('x') as f:
        print(json.dumps(checked, indent=2), file=f)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('data', type=Path)
    parser.add_argument('reference', type=Path)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--generate', action='store_true')
    action.add_argument('--play', choices=CONFIG)
    action.add_argument('--replay', type=Path)
    args = parser.parse_args()
    if args.generate:
        build(args.reference,args.data/'development.pgn',PRIOR,865011,32)
        validate(args.data,args.reference)
    elif args.play:
        play(args.data, args.reference, args.play)
    else:
        replay(args.data, args.reference, args.replay)
