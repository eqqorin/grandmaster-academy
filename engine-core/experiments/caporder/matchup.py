"""Run both frozen capture history schedules, auditing against the prior study."""
from pathlib import Path
import sys,subprocess as sp
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'invasion'
PRIOR=HERE.parent/'lantern'
BOOK=OLD/'development.pgn'
sys.path.insert(0,str(OLD))
import run as history
from run import (record,archive,check_match,verify,require,digest,load,paired_results,
                 check_log,timings,SCRIPTS)

SCHEDULE=[('caporder-external',40,8,2),('caporder-parent',48,16,3)]


def validate(ref):
    s=load(HERE/'lock.json')
    frozen=history.validate(ref)
    checks=load(PRIOR/'build.json')
    require(checks['parity']==1279 and checks['tests']==79 and checks['clippy_warnings']==0)
    require(load(PRIOR/'trial-wasm.json')['checked']==20739)
    require(digest(PRIOR/'build.json')==s['build'] and digest(PRIOR/'ledger.json')==s['tactics'])
    require(checks['captures']==digest(PRIOR/'captures.rs'))
    require(load(PRIOR/'ledger.json')['engines']==s['engines'][:2])
    require(s['engines']==[frozen[0],checks['native'],digest(ref),frozen[0]])
    require(s['book']==digest(BOOK)==load(OLD/'book-check.json')['hash'])
    require(s['prior']==digest(PRIOR/'series.json'))
    require(s['driver']==digest(SCRIPTS/'gauntlet.py'))
    require(s['history']==digest(OLD/'run.py'))
    require(load(PRIOR/'series.json')['archive']==dict(games=856,wins=0,draws=3,losses=853))
    require(load(PRIOR/'series.json')['next_offset']==40)
    for k,h in s['files'].items():
        require(digest(HERE/k)==h)
    plan=(HERE/'MATCH.md').read_text()
    require(all(k in plan for k in [*s['engines'],s['book'],digest(HERE/'lock.json')]))
    return s['engines']


def play(d, ref, trial, parent):
    hashes = validate(ref)
    require([digest(trial),digest(parent)]==[hashes[1],hashes[3]])
    driver = SCRIPTS / 'gauntlet.py'
    require(digest(driver)==load(HERE/'lock.json')['driver'])
    d.mkdir()
    for tag,start,count,i in SCHEDULE:
        path = d / (tag + '.jsonl')
        command = (['taskset','-c','6',sys.executable,driver,trial,ref,'--jobs','1',
                    '--ms','250','--full-reference'] if i==2 else
                   [sys.executable,SCRIPTS/'gauntlet.py',trial,parent,'--jobs','2','--nodes','24000'])
        sp.run(command+['--book',BOOK,'--pairs',str(count),'--offset',str(start),'--out',path],check=True)
        with path.with_suffix('.pgn').open('x') as f:
            f.write(archive(path,BOOK))


def audit(d,ref,dest):
    hashes=validate(ref)
    dest.mkdir()
    matches={}
    failed=[]
    paired_results.HERE=d
    for tag,start,count,i in SCHEDULE:
        m=check_match(d,dest,BOOK,tag,[hashes[1],hashes[i]],start,count,
                      None if i==2 else 24000,250 if i==2 else None)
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
    require(proof['games']==16 and proof['wins']==matches['caporder-external']['wins'])
    record(dest/'verified.json',proof)
    series=load(PRIOR/'series.json')
    require(proof['reference']==series['reference'])
    for bucket in (series['archive'],series['builds'][hashes[2]]):
        for k in ('games','wins','draws','losses'):
            bucket[k]+=proof[k]
    for k,n in series['archive'].items():
        require(n==sum(b[k] for b in series['builds'].values()))
    result=dict(reference=series['reference'],builds=series['builds'],archive=series['archive'],
                prior=digest(PRIOR/'series.json'),plan=digest(HERE/'MATCH.md'),current=digest(manifest),
                next_offset=64,search_reliability_passed=not failed,failures=failed,release=False)
    record(dest/'series.json',result)
    prev=load(PRIOR/'cumulative.json')
    require(prev['games']==load(PRIOR/'series.json')['archive'] and prev['paired_openings']==428)
    moves=[[],[]]
    zeros=[]
    check_log(d/'caporder-external.jsonl',matches['caporder-external'],moves,zeros)
    now=[timings(x) for x in moves]
    keys=('moves','no_search','no_search_at_least_double','at_least_double')
    logged=[{k:a[k]+b[k] for k in keys} for a,b in zip(prev['logged'],now,strict=True)]
    cumulative=dict(games=series['archive'],paired_openings=prev['paired_openings']+proof['matches'][0]['pairs'],
                    timing=now,logged=logged,logged_games=prev['logged_games']+16,zero=prev['zero']+zeros,
                    previous=digest(PRIOR/'cumulative.json'),replay=digest(dest/'verified.json'))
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
