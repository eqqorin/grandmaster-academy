"""On the shared 4,000-node misses, do larger budgets recover the exact key?"""
from collections import Counter
from contextlib import ExitStack
from pathlib import Path
import sys
import json

import chess.engine
import chess.syzygy

from sample import diagram, digest, configure, proof, ROOT


def review(tables,default,both):
    path=Path(__file__).with_name('sample.json')
    inputs=json.loads(path.read_text())
    if inputs['engines']!=[digest(default),digest(both)]:
        raise ValueError('Changed engines')
    for line in (ROOT/'syzygy.sha256').read_text().splitlines():
        expected, file = line.split()
        if digest(tables/file)!=expected:
            raise ValueError(file)
    rows=[(i,bytes.fromhex(r)) for i,r,tag,*_ in inputs['errors'] if tag in ('LL','DD')]
    if len(rows)!=179:
        raise ValueError('Missing cases')
    results=[]
    with ExitStack() as stack:
        table=stack.enter_context(chess.syzygy.open_tablebase(str(tables)))
        players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                 for p in [default,both]]
        for p in players:
            configure(p)
        for budget in (32000,128000):
            counts={2:Counter(),4:Counter()}
            changed=[]
            for i,row in rows:
                b,key,goal=diagram(row)
                values={}
                for m in list(b.legal_moves):
                    b.push(m)
                    values[m.uci()]=-table.probe_wdl(b)
                    b.pop()
                if max(values.values())!=goal or [m for m,v in values.items() if v==goal]!=[key.uci()]:
                    raise ValueError('Different outcome')
                answers=[proof(p,b,budget) for p in players]
                tag=''.join('Y' if r['move']==key.uci() else 'N' for r in answers)
                counts[row[8]][tag]+=1
                changed.append([i,tag,*[r['move'] for r in answers]])
            print(budget,counts,file=sys.stderr,flush=True)
            results.append(dict(nodes=budget,won=counts[4],saved=counts[2],choices=changed))
    return dict(source=digest(path),tests=results)


if __name__=='__main__':
    print(json.dumps(review(*map(Path,sys.argv[1:])),indent=2))
