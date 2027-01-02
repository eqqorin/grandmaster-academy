"""Play and independently verify the planned games. No engine gets tablebase access."""
from argparse import ArgumentParser
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'races'))
from study import SCRIPTS, archive, check_match, digest, load, verify
from audit import audit

BOOK = HERE.parent/'continuation/development.pgn'
PLAN = 'bca3835360f06375f026e263019efdb26c1e61f71a51cde542af6dec56ea1fa0'
INPUTS = {
    'PLAN.md': PLAN,
    'search.patch': '9d80ffab0dc583c97ba28032822b92dbd2a999cae44f5cabba540dc8f348b0d5',
    'scouts.rs': '225a65714c52d3ea1880065ed76f4af01ad51993d5b55ea932ea06b2d4b462c0',
}
GAMES = [('scout-external',0,8,None,150), ('scout-default',8,32,12000,None)]


def guard(src, reference):
    for path, checksum in INPUTS.items():
        if digest(HERE/path)!=checksum:
            raise ValueError(path)
    plan = (HERE/'PLAN.md').read_text()
    depth = load(src/'depth.json')
    engines = depth['engines']
    if (len(set(engines+[digest(reference)]))!=3 or engines[0] not in plan or
            digest(BOOK) not in plan or digest(reference) not in plan or depth['positions']!=128):
        raise ValueError('Study inputs')
    for n in (10000,20000):
        record = load(src/f'test-{n}.json')
        if (record['nodes']!=n or record['checks']!=1279 or record['engines']!=engines or
                record['puzzles']!=digest(HERE.parents[2]/'assets/problems.json')):
            raise ValueError('Changed tactics')
    return engines


def play(src, reference):
    prior = audit()
    if prior != load(HERE.parent/'races/audit.json'):
        raise ValueError('Earlier match archive changed')
    engines = guard(src, reference)
    if [digest(src/f'{p}-uci') for p in ('clean','trial')] != engines:
        raise ValueError('Preflight builds changed')
    for tag,*_ in GAMES:
        if (src/(tag+'.jsonl')).exists() or (src/(tag+'.pgn')).exists():
            raise FileExistsError('Refuse duplicate schedule')
    for tag, offset, count, nodes, ms in GAMES:
        params = ['--ms',str(ms),'--full-reference'] if ms else ['--nodes',str(nodes)]
        opponent = reference if ms else src/'clean-uci'
        path = src/(tag+'.jsonl')
        sub = ['taskset','-c','6' if ms else '0,1',sys.executable,SCRIPTS/'gauntlet.py',
               src/'trial-uci',opponent,'--book',BOOK,'--offset',str(offset),'--pairs',str(count),
               '--jobs','1' if ms else '2',*params,'--out',path]
        subprocess.run(sub,check=True)
        with (src/(tag+'.pgn')).open('x') as out:
            out.write(archive(path,BOOK))


def inspect(src, reference, dest):
    control,trial = guard(src,reference)
    results = {}
    for tag, offset, count, nodes, ms in GAMES:
        hashes = [trial,digest(reference) if ms else control]
        results[tag] = check_match(src,dest,BOOK,tag,hashes,offset,count,nodes,ms)
    path = dest/'matches.json'
    with path.open('x') as f:
        print(json.dumps(results,indent=2),file=f)
    proof = verify(reference,[path],[BOOK])
    prior = load(HERE.parent/'races/audit.json')
    if (proof['reference']!=prior['reference'] or proof['games']!=16
            or proof['sha256'] not in prior['builds']):
        raise ValueError('Reference identity')
    with (dest/'verified.json').open('x') as f:
        print(json.dumps(proof,indent=2),file=f)
    for bucket in [prior['archive'], prior['builds'][proof['sha256']]]:
        for k in ['games','wins','draws','losses']:
            bucket[k]+=proof[k]
    summary = {k:prior[k] for k in ['reference','builds','archive']}
    summary.update(plan=PLAN, prior=digest(HERE.parent/'races/audit.json'),
                   current=digest(path), internal=results['scout-default']['pair_histogram'])
    with (dest/'summary.json').open('x') as f:
        print(json.dumps(summary,indent=2),file=f)
    print(summary)


if __name__=='__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('data',type=Path)
    parser.add_argument('reference',type=Path)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--play',action='store_true')
    action.add_argument('--replay',type=Path)
    args = parser.parse_args()
    if args.play:
        play(args.data,args.reference)
    else:
        inspect(args.data,args.reference,args.replay)
