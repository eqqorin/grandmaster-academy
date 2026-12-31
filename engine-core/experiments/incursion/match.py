"""Play and verify the fixed incursion schedule from the repository root."""
from argparse import ArgumentParser
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path('engine-core/experiments').resolve()
sys.path.insert(0,str(ROOT/'races'))
from study import SCRIPTS, archive, check_match, digest, load, verify

BOOK = ROOT/'continuation/development.pgn'
PLAN = 'b580098a1d8576adbf9c9bee01828dbf3f2fffe4c733895c9756b1c4fc7a06dd'
MATCHES = [('incursion-external',40,8,None,150),('incursion-default',48,24,12000,None)]
FILES = {
    'MATCH.md':PLAN,
    'PLAN.md':'2a5ebf2b0d4bd35dcb9184df42b06a204175a06ec9228f9931b58c2700ae702b',
    'incursion.rs':'1d160982e0cd4bc8ecbc4f34091afd7f4b07efb9426e0f8fa4d5395ec3bb4e8a',
    'eval.patch':'817e26ff122f4f86b4e0897163310c99384ed412d20292fdb389d45fcb751e7e',
    'screen.json':'9483bb9528b36c1b6ddfdcdb3a92bb78f76b9706fdb889879e761c98e4a92cb2',
    'test-10000.json':'1cbe565f613459f30301a5aee9c7c425dfc6e2ebe0f2dd52f23eb7294618f49d',
    'test-20000.json':'6423017f8db363a89fb8d27c8bc568eba05fe59e736737f1a6c4339d59ac7741',
}


def check(src, reference):
    for path,sha in FILES.items():
        if digest(src/path)!=sha:
            raise ValueError(path)
    old = load(ROOT/'scouts/matches.json')
    occupied = [i for m in old.values() for i in range(m['offset'],m['offset']+m['opening_pairs'])]
    if (sorted(occupied)!=list(range(40)) or
            any(not m['complete'] or m['book']!=digest(BOOK) for m in old.values())):
        raise ValueError('Earlier schedule')
    screen = load(src/'screen.json')
    control,trial,ref = screen['engines']
    plan = (src/'MATCH.md').read_text()
    if (ref!=digest(reference) or len({control,trial,ref})!=3 or screen['verified']!=156
            or any(v not in plan for v in [control,trial,ref,digest(BOOK)])):
        raise ValueError('Unexpected preparation')
    for n in (10000,20000):
        test = load(src/f'test-{n}.json')
        if test['engines']!=[control,trial] or test['checks']!=1279 or test['nodes']!=n:
            raise ValueError('Problem set changed')
    return control,trial


def play(src,reference,default,candidate):
    control,trial = check(src,reference)
    if digest(default)!=control or digest(candidate)!=trial:
        raise ValueError('Player build changed')
    for name,*_ in MATCHES:
        for suffix in ('.jsonl','.pgn'):
            if (src/(name+suffix)).exists():
                raise FileExistsError('This schedule has already started')
    for name,offset,count,nodes,ms in MATCHES:
        target=src/(name+'.jsonl')
        args=['--ms',str(ms),'--full-reference'] if ms else ['--nodes',str(nodes)]
        subprocess.run(['taskset','-c','6' if ms else '0,1',sys.executable,SCRIPTS/'gauntlet.py',
                        candidate,reference if ms else default,'--book',BOOK,'--offset',str(offset),
                        '--pairs',str(count),'--jobs','1' if ms else '2',*args,'--out',target],check=True)
        with (src/(name+'.pgn')).open('x') as out:
            out.write(archive(target,BOOK))


def write(path,data):
    with path.open('x') as out:
        print(json.dumps(data,indent=2),file=out)


def replay(src,reference,dest):
    control,trial = check(src,reference)
    matches={}
    for name,offset,count,nodes,ms in MATCHES:
        hashes=[trial,digest(reference) if ms else control]
        matches[name]=check_match(src,dest,BOOK,name,hashes,offset,count,nodes,ms)
    path=dest/'matches.json'
    write(path,matches)
    proof=verify(reference,[path],[BOOK])
    previous=ROOT/'scouts/summary.json'
    summary=load(previous)
    if proof['reference']!=summary['reference'] or proof['games']!=16:
        raise ValueError('Opponent')
    write(dest/'verified.json',proof)
    for bucket in (summary['archive'],summary['builds'][proof['sha256']]):
        for k in ('games','wins','draws','losses'):
            bucket[k]+=proof[k]
    summary.update(prior=digest(previous),plan=PLAN,current=digest(path),
                   internal=matches['incursion-default']['pair_histogram'])
    write(dest/'summary.json',summary)
    print(summary['archive'],summary['internal'])


if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('data',type=Path)
    parser.add_argument('reference',type=Path)
    action=parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--play',type=Path,nargs=2,metavar=('DEFAULT','CANDIDATE'))
    action.add_argument('--replay',type=Path)
    args=parser.parse_args()
    if args.play:
        play(args.data,args.reference,*args.play)
    else:
        replay(args.data,args.reference,args.replay)
