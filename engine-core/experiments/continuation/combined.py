"""Verify combined-build results and calculate the archive score across both hosts."""
from pathlib import Path
import sys

from followup import sign, write
from study import BOOK, ROOT, archive, check_match, digest, load, verify


def validate(src, dest, engine):
    prior = ROOT/'second'
    previous = load(prior/'original-host.json')
    if (digest(ROOT/'COMBINE.md') != '5384cbd58675de4e170e5855295dc6f5b143fff76c260174c54a950e00bb2726'
            or digest(BOOK) != '3c2be4624c3a2c21da293e524eb452400493ee84afd5f7e109e2b0bfea753e17'
            or digest(engine) != previous['sha256']):
        raise ValueError('Changed inputs')
    cont, control = load(prior/'matches.json')['return-default']['hashes']
    alt = load(src/'combined-endings.json')
    both = alt['engine']
    if (len({both, control, cont, digest(engine)}) != 4 or alt['nodes']!=4000 or
            alt['checks']['traps']['sample']!=load(ROOT/'outcomes.json')['sample'] or
            alt['checks']['only']['sample']!=load(ROOT.parent/'passers/only.json')['sample']):
        raise ValueError('Unexpected build or sample')
    for n in [10000,20000]:
        r=load(src/f'both-{n}.json')
        orig=load(ROOT/f'test-{n}.json')
        if (r['engines']!=[control,both] or r['puzzles']!=orig['puzzles'] or r['nodes']!=n
                or r['checks']!=1279 or r['scores'][0]!=orig['scores'][0]):
            raise ValueError('Wrong comparison')
    data={}
    for tag, adversary, start, pairs, nodes, ms in [
            ('both-external',digest(engine),96,8,None,150),
            ('both-continuation',cont,104,24,12000,None)]:
        log=src/(tag+'.jsonl')
        pgn=src/(tag+'.pgn')
        if not pgn.exists():
            with pgn.open('x') as stream:
                stream.write(archive(log,BOOK))
        data[tag]=check_match(src,dest,BOOK,tag,[both,adversary],start,pairs,nodes,ms)
    manifest=dest/'matches.json'
    write(manifest,data)
    check=verify(engine,[manifest],[BOOK])
    if check['games']!=16 or check['reference']!=previous['reference']:
        raise ValueError('Reference changed')
    write(dest/'verified.json',check)
    hosted=load(ROOT/'verified.json')
    reports=[previous,hosted,check]
    keys=[m['pgn_sha256'] for r in reports for m in r['matches']]
    if len(set(keys))!=len(keys) or hosted['reference']!=check['reference']:
        raise ValueError('Duplicate archive or different settings')
    counts={key:sum(r[key] for r in reports) for key in ['games','wins','draws','losses']}
    if counts['games']!=sum(counts[key] for key in ('wins','draws','losses')):
        raise ValueError('Incomplete results')
    results=dict(archives=counts,sets=[dict(sha256=r['sha256'],games=r['games'],wins=r['wins'],
                 draws=r['draws'],losses=r['losses']) for r in reports],
                 internal=sign(data['both-continuation']['pair_histogram']))
    write(dest/'summary.json',results)
    print(results)


if __name__=='__main__':
    validate(*map(Path,sys.argv[1:]))
