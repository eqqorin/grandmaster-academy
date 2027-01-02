"""Preregistered, nonresumable play or independent read-only replay of existing inputs."""
import argparse
import json
from pathlib import Path
import subprocess as sp
import sys

from rank import rank, require, digest, load, HERE, LIFTS
sys.path.insert(0,str(HERE.parent/'repetitions'))
from paired import SCRIPTS, BOOK, ROOT, record, check_match, verify, archive

PLAN='fa7c6c408885606ce8cd5f75878aff313456502824044e56ced5db9302e62915'
SCHEDULE=[('escape-external',200,16,2),('escape-default',216,20,0),('escape-parent',236,20,3)]


def inputs(reference):
    info=load(HERE/'screen.json')
    ids=info['engines']
    selected=rank(HERE)
    require(len(set(ids))==4 and selected==load(HERE/'comparison.json'))
    require(digest(HERE/'MATCH.md')==PLAN and selected['selected']==info['selected'])
    plan=(HERE/'MATCH.md').read_text()
    require(all(sha in plan for sha in [*ids,digest(BOOK),digest(HERE/'screen.json')]))
    for path,sha in info['sources'].items():
        require(digest(HERE/path)==sha)
    require(ids[2]==digest(reference) and ids[2]==load(LIFTS/'screen.json')['engines'][2])
    require([ids[0],ids[1],ids[3]]==[selected['results'][name]['binary']
            for name in ['default',info['selected'],'combined']])
    used=[]
    for name in ('scouts','incursion','repetitions','approach','shelter','lifts'):
        for m in load(ROOT/name/'matches.json').values():
            require(m['book']==digest(BOOK) and m['complete'])
            used.extend(range(m['offset'],m['offset']+m['opening_pairs']))
    require(sorted(used)==list(range(200)))
    for _,offset,n,_ in SCHEDULE:
        used.extend(range(offset,offset+n))
    require(sorted(used)==list(range(256)))
    return ids


def play(dest,engines):
    require(list(map(digest,engines))==inputs(engines[2]))
    dest.mkdir()
    for name,start,pairs,opponent in SCHEDULE:
        ref=opponent==2
        time=['--ms','150','--full-reference'] if ref else ['--nodes','12000']
        path=dest/(name+'.jsonl')
        sp.run(['taskset','-c','6' if ref else '0,1',sys.executable,SCRIPTS/'gauntlet.py',
                engines[1],engines[opponent],'--book',BOOK,'--offset',str(start),'--pairs',str(pairs),
                '--jobs','1' if ref else '2',*time,'--out',path],check=True)
        with (dest/(name+'.pgn')).open('x') as f:
            f.write(archive(path,BOOK))


def audit(data,reference,dest):
    ids=inputs(reference)
    dest.mkdir()
    matches={}
    for name,start,pairs,opponent in SCHEDULE:
        ref=opponent==2
        m=check_match(data,dest,BOOK,name,[ids[1],ids[opponent]],start,pairs,
                      None if ref else 12000,150 if ref else None)
        require(not any(m['zero_nodes']+m['zero_depth']) and sum(m['pair_histogram'])==pairs)
        matches[name]=m
    manifest=dest/'matches.json'
    record(manifest,matches)
    proof=verify(reference,[manifest],[BOOK])
    prior=LIFTS/'series.json'
    series=load(prior)
    require(proof['reference']==series['reference'] and proof['games']==32 and
            series['archive']==dict(games=384,wins=0,draws=2,losses=382))
    record(dest/'verified.json',proof)
    for bucket in (series['archive'],series['builds'][ids[2]]):
        for metric in ('games','wins','draws','losses'):
            bucket[metric]+=proof[metric]
    for k,v in series['archive'].items():
        require(sum(part[k] for part in series['builds'].values())==v)
    series.update(prior=digest(prior),plan=PLAN,current=digest(manifest),
                  internal=matches['escape-default']['pair_histogram'],
                  parent=matches['escape-parent']['pair_histogram'])
    record(dest/'series.json',series)
    print(series['archive'],series['internal'],series['parent'])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('data',type=Path)
    parser.add_argument('reference',type=Path)
    action=parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--play',nargs=3,type=Path,metavar=('DEFAULT','TRIAL','PARENT'))
    action.add_argument('--audit',type=Path)
    action.add_argument('--check',action='store_true')
    a=parser.parse_args()
    if a.play:
        control,trial,parent=a.play
        play(a.data,[control,trial,a.reference,parent])
    elif a.audit:
        audit(a.data,a.reference,a.audit)
    else:
        print(inputs(a.reference))
