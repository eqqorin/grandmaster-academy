"""Play each registered pair once. Replays preserve zero-depth failures in their own field."""
import json
from pathlib import Path
import subprocess as sp
import sys

from branches_cf import HERE, digest, require, OLD as PREVIOUS
from selection import score
sys.path.insert(0,str(HERE.parent/'repetitions'))
from paired import SCRIPTS, record, check_match, verify, archive, load

OLD=HERE.parent/'escapes'
BOOK=OLD/'development.pgn'
PLAN='5043e12a94d5fb83610683f804b96bea6136cf464f70658ad06a0859706e8a25'
SCHEDULE=[('levers-external',36,12,2),('levers-default',48,20,0),('levers-parent',68,20,3)]


def validate(ref):
    meta=load(HERE/'screen.json')
    hashes=meta['engines']
    require(meta['selected']=='rescue' and score(HERE)==meta)
    require(digest(ref)==hashes[2]==load(OLD/'verified.json')['sha256'])
    require(meta['book']==digest(BOOK)==load(OLD/'book-check.json')['hash'])
    require(meta['old_series']==digest(PREVIOUS/'series.json'))
    for name,key in meta['sources'].items():
        require(digest(HERE/name)==key)
    plan=(HERE/'MATCH.md').read_text()
    require(digest(HERE/'MATCH.md')==PLAN)
    require(all(t in plan for t in [*hashes,digest(BOOK),digest(HERE/'screen.json')]))
    return hashes


def play(data,ref,control,trial,*prior):
    paths=[control,trial,ref,*prior]
    require([digest(path) for path in paths]==validate(ref))
    require(load(PREVIOUS/'series.json')['next_offset']==36)
    data.mkdir()
    for tag,offset,pairs,index in SCHEDULE:
        external=index==2
        path=data/(tag+'.jsonl')
        flags=['--ms','150','--full-reference'] if external else ['--nodes','12000']
        sp.run(['taskset','-c','6' if external else '0,1',sys.executable,SCRIPTS/'gauntlet.py',
                trial,paths[index],'--book',BOOK,'--pairs',str(pairs),'--offset',str(offset),
                '--jobs','1' if external else '2',*flags,'--out',path],check=True)
        with path.with_suffix('.pgn').open('x') as f:
            f.write(archive(path,BOOK))


def audit(data,ref,dest):
    hashes=validate(ref)
    dest.mkdir()
    matches={}
    failed=[]
    for tag,offset,pairs,index in SCHEDULE:
        external=index==2
        m=check_match(data,dest,BOOK,tag,[hashes[1],hashes[index]],offset,pairs,
                      None if external else 12000,150 if external else None)
        require(sum(m['pair_histogram'])==pairs and not any(m['missing_depth']+m['missing_nodes']))
        require(m['complete'] and m['wins']+m['losses']+m['draws']==pairs*2)
        if any(m['zero_depth']+m['zero_nodes']):
            failed.append(dict(tag=tag,zero_nodes=m['zero_nodes'],zero_depth=m['zero_depth'],
                               details=m['candidate_depth_zero']))
        matches[tag]=m
    manifest=dest/'matches.json'
    record(manifest,matches)
    proof=verify(ref,[manifest],[BOOK])
    require(proof['games']==24 and proof['wins']==matches[SCHEDULE[0][0]]['wins'])
    record(dest/'verified.json',proof)
    prior=PREVIOUS/'series.json'
    series=load(prior)
    require(proof['reference']==series['reference'])
    require(series['archive']==dict(games=440,wins=0,draws=2,losses=438))
    for bucket in (series['archive'],series['builds'][hashes[2]]):
        for k in ('games','wins','draws','losses'):
            bucket[k]+=proof[k]
    for k,n in series['archive'].items():
        require(n==sum(b[k] for b in series['builds'].values()))
    result=dict(reference=series['reference'],builds=series['builds'],archive=series['archive'],
                prior=digest(prior),plan=PLAN,current=digest(manifest),next_offset=88,
                internal={t:m['pair_histogram'] for t,m in matches.items() if not m['reference']},
                search_reliability_passed=not failed,failures=failed,release=False)
    record(dest/'series.json',result)
    print(result['archive'],result['internal'],failed)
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
