"""Timed development games for the isolated sliding attack change."""
from pathlib import Path
import sys
import subprocess as sp

HERE = Path(__file__).resolve().parent
OLD = HERE.parent
BOOK = OLD / 'development.pgn'
sys.path.insert(0, str(OLD.parent / 'levers'))
from match import SCRIPTS, record, check_match, verify, archive, load, require, digest
from runpy import run_path
history = run_path(str(OLD.parent / 'escapes/archive.py'))
check_log, timings = history['check_log'], history['timings']
import paired_results

SCHEDULE = [('lanes-external', 0, 12, 2)]


def validate(ref):
    s = load(HERE / 'screen.json')
    hashes = s['engines']
    previous = load(OLD / 'screen.json')
    speed = load(OLD / 'speed.json')
    require(hashes == [previous['engines'][0], speed['builds'][1], digest(ref), speed['builds'][0]])
    require(hashes[2:] == previous['engines'][2:])
    require(s['book'] == digest(BOOK) == load(OLD / 'book-check.json')['hash'])
    require(s['wasm'] == speed['wasm'] and speed['routine'] == digest(OLD / 'lanes.rs'))
    require(s['prior'] == digest(OLD / 'series.json'))
    require(load(OLD / 'series.json')['archive'] == dict(games=536, wins=0, draws=2, losses=534))
    require(load(OLD / 'throughput.json')['requests'] == 96 and len(speed['tests']) == 72)
    for name, key in s['sources'].items():
        require(digest(HERE / name) == key)
    plan = (HERE / 'MATCH.md').read_text()
    require(all(k in plan for k in (hashes[1], hashes[2], s['book'], s['prior'], digest(HERE / 'screen.json'))))
    return hashes


def play(d, ref, trial):
    require(digest(trial) == validate(ref)[1])
    d.mkdir()
    tag, start, count, _ = SCHEDULE[0]
    path = d / (tag + '.jsonl')
    sp.run(['taskset', '-c', '6', sys.executable, SCRIPTS / 'gauntlet.py', trial, ref,
            '--book', BOOK, '--pairs', str(count), '--offset', str(start), '--jobs', '1',
            '--ms', '150', '--full-reference', '--out', path], check=True)
    with path.with_suffix('.pgn').open('x') as f:
        f.write(archive(path, BOOK))


def audit(d,ref,dest):
    hashes=validate(ref)
    dest.mkdir()
    matches={}
    failed=[]
    paired_results.HERE=d
    for tag,start,count,i in SCHEDULE:
        m=check_match(d,dest,BOOK,tag,[hashes[1],hashes[i]],start,count,
                      None if i==2 else 12000,150 if i==2 else None)
        require(sum(m['pair_histogram'])==count and not any(m['missing_depth']+m['missing_nodes']))
        require(m['complete'] and m['wins']+m['losses']+m['draws']==count*2)
        if any(m['zero_depth']+m['zero_nodes']):
            failed.append(dict(tag=tag,zero_nodes=m['zero_nodes'],zero_depth=m['zero_depth'],
                               details=m['candidate_depth_zero']))
        matches[tag]=m
    manifest=dest/'matches.json'
    record(manifest,matches)
    paired={k:paired_results.tally(k,v) for k,v in matches.items()}
    record(dest/'paired.json',paired)
    proof=verify(ref,[manifest],[BOOK])
    require(proof['games']==24 and proof['wins']==matches['lanes-external']['wins'])
    record(dest/'verified.json',proof)
    series=load(OLD/'series.json')
    require(proof['reference']==series['reference'])
    for bucket in (series['archive'],series['builds'][hashes[2]]):
        for k in ('games','wins','draws','losses'):
            bucket[k]+=proof[k]
    for k,n in series['archive'].items():
        require(n==sum(b[k] for b in series['builds'].values()))
    result=dict(reference=series['reference'],builds=series['builds'],archive=series['archive'],
                prior=digest(OLD/'series.json'),plan=digest(HERE/'MATCH.md'),current=digest(manifest),
                next_offset=12,search_reliability_passed=not failed,failures=failed,release=False)
    record(dest/'series.json',result)
    prev=load(OLD/'cumulative.json')
    require(prev['games']==load(OLD/'series.json')['archive'] and prev['paired_openings']==268)
    moves=[[],[]]
    zeros=[]
    check_log(d/'lanes-external.jsonl',matches['lanes-external'],moves,zeros)
    now=[timings(x) for x in moves]
    keys=('moves','no_search','no_search_at_least_double','at_least_double')
    logged=[{k:a[k]+b[k] for k in keys} for a,b in zip(prev['logged'],now,strict=True)]
    cumulative=dict(games=series['archive'],paired_openings=prev['paired_openings']+proof['matches'][0]['pairs'],
                    timing=now,logged=logged,logged_games=prev['logged_games']+24,zero=prev['zero']+zeros,
                    previous=digest(OLD/'cumulative.json'),replay=digest(dest/'verified.json'))
    record(dest/'cumulative.json',cumulative)
    print(result['archive'],failed)
    if failed:
        print('FAILED search reliability',file=sys.stderr)
        raise SystemExit(2)


if __name__=='__main__':
    op=sys.argv[1]
    args=list(map(Path,sys.argv[2:]))
    if op=='--play':
        play(*args)
    elif op=='--audit':
        audit(*args)
    elif op=='--check':
        print(validate(*args))
    else:
        raise ValueError(op)
