"""Test transfer on all four existing different-file populations, without reselecting."""
from pathlib import Path
import sys
import json
from answers import HERE, scan, require, load, digest
from keys import diagram
from runpy import run_path
TRANSFER={'levers':'connected','pawnnet':'spaced','rookrace':'wide'}
PARTIAL=['f20c752a7bf8a1e72ba6e178259f6fa26d38439695fda4c95651e4812661e5ba',
         '58577967ff17ddfd91b5e095beaca04517c51cd23e04210117ea8740bc315de6',
         '468cb6ab1ffc548ef2c016268c6abd42fe048beae6c9457005bcbf2e270a5a9f']

OLD=(('escapes','escapes'),('levers','levers/connected'),('pawnnet','pawnnet/spaced'),
     ('rookrace','rookrace/wide'))


def run(work):
    tool=work/'scanner/target/release'
    expected=load(HERE/'answers.json')
    require(digest(tool/'scan')==expected['scanner'] and digest(tool/'budget')==expected['driver'])
    results={}
    for family, folder in OLD:
        decode=diagram if family=='escapes' else run_path(
            str(HERE.parent/family/(TRANSFER[family]+'.py')))['diagram']
        saved=PARTIAL if family=='escapes' and (work/family).exists() else None
        values=scan(work.parent/folder,work/family,tool/'scan',tool/'budget',
                    labels=HERE.parent/family/'keys.json',decode=decode,saved=saved)
        results[family]=values
        print(family,values['total'],file=sys.stderr,flush=True)
    overall={k:[sum(col) for col in zip(*(v[k] for v in results.values()),strict=True)]
             for k in ('total','wins','draws')}
    require(overall['total'][0]==9116750)
    return dict(reused=overall,results=results)


if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1])),indent=2))
