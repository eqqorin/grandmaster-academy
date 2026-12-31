"""Run the fixed paired comparison or recreate its audit in a new directory."""
from argparse import ArgumentParser
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT/'races'))
from study import SCRIPTS, archive, check_match, digest, load, verify

BOOK = ROOT/'continuation/development.pgn'
PLAN = '51a287aae738d3b885d6c82cc74745e7fddf77042f3605d78737fbbd26a7b3af'
SCHEDULE = [('visit-external', 72, 8, None, 150), ('visit-default', 80, 24, 12000, None)]


def preflight(reference):
    if digest(HERE/'MATCH.md') != PLAN:
        raise ValueError('Changed plan')
    plan = (HERE/'MATCH.md').read_text()
    players = load(HERE/'screen.json')['engines']
    if (len(set(players)) != 3 or digest(reference) != players[2] or
            any(x not in plan for x in players + [digest(BOOK)])):
        raise ValueError('Engines or openings')
    for f in ('repeats.rs', 'search.patch', 'analysis.json', 'screen.json'):
        if digest(HERE/f) not in plan:
            raise ValueError(f)
    prior = []
    for folder in ('scouts', 'incursion'):
        for match in load(ROOT/folder/'matches.json').values():
            if not match['complete'] or match['book'] != digest(BOOK):
                raise ValueError('Earlier match')
            prior.extend(range(match['offset'], match['offset']+match['opening_pairs']))
    if sorted(prior) != list(range(72)):
        raise ValueError('Book use')
    return players


def play(data, reference, control, trial, *, validate=preflight, schedule=SCHEDULE):
    if [digest(control), digest(trial), digest(reference)] != validate(reference):
        raise ValueError('Executables')
    data.mkdir()
    for stem, start, pairs, nodes, ms in schedule:
        path = data/(stem+'.jsonl')
        limit = ['--ms', str(ms), '--full-reference'] if ms else ['--nodes', str(nodes)]
        subprocess.run(['taskset', '-c', '6' if ms else '0,1', sys.executable,
                        SCRIPTS/'gauntlet.py', trial, reference if ms else control,
                        '--book', BOOK, '--offset', str(start), '--pairs', str(pairs),
                        '--jobs', '1' if ms else '2', *limit, '--out', path], check=True)
        with (data/(stem+'.pgn')).open('x') as out:
            out.write(archive(path, BOOK))


def record(path, data):
    with path.open('x') as f:
        print(json.dumps(data, indent=2), file=f)


def audit(data, reference, dest, *, validate=preflight, schedule=SCHEDULE, plan=PLAN,
          previous=ROOT/'incursion/summary.json', expected=(320, 0, 1, 319)):
    control, trial, ref = validate(reference)
    dest.mkdir()
    matches = {}
    for stem, start, pairs, nodes, ms in schedule:
        hashes = [trial, ref if ms else control]
        matches[stem] = check_match(data, dest, BOOK, stem, hashes, start, pairs, nodes, ms)
    manifest = dest/'matches.json'
    record(manifest, matches)
    proof = verify(reference, [manifest], [BOOK])
    series = load(previous)
    if (proof['reference'] != series['reference'] or proof['games'] != 16 or
            tuple(series['archive'][k] for k in ('games', 'wins', 'draws', 'losses')) != expected):
        raise ValueError('Reference series')
    record(dest/'verified.json', proof)
    for bucket in (series['archive'], series['builds'][ref]):
        for metric in ('games', 'wins', 'draws', 'losses'):
            bucket[metric] += proof[metric]
    series.update(prior=digest(previous), plan=plan, current=digest(manifest),
                  internal=matches[schedule[1][0]]['pair_histogram'])
    record(dest/'series.json', series)
    print(series['archive'], series['internal'])


def run(validate=preflight, schedule=SCHEDULE, **options):
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('data', type=Path)
    parser.add_argument('reference', type=Path)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--play', nargs=2, type=Path, metavar=('CONTROL','TRIAL'))
    action.add_argument('--audit', type=Path)
    args = parser.parse_args()
    if args.play:
        play(args.data, args.reference, *args.play, validate=validate, schedule=schedule)
    else:
        audit(args.data, args.reference, args.audit, validate=validate, schedule=schedule, **options)


if __name__ == '__main__':
    run()
