"""Check the remaining promotion traps against exact outcomes, independently of the puzzle key."""
from collections import Counter
from contextlib import ExitStack
from hashlib import sha256
import json
from pathlib import Path
import sys

import chess.engine
import chess.syzygy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'passers'))
from exceptions import ROOT, compare, configure, diagram, digest, mirror, proof, select


def remaining(source):
    manifest = json.loads((ROOT / 'tablecheck.json').read_text())
    first = set(map(bytes, json.loads((source / 'keys.json').read_text())))
    tested = [r for r,_ in select(source,manifest)]
    signature = sha256(b''.join(tested)).hexdigest()
    if signature != json.loads((ROOT/'exceptions.json').read_text())['sample']:
        raise ValueError('Changed exclusion sample')
    skip = first | set(tested)
    skip |= {mirror(r) for r in skip}
    seen = set()
    for f in manifest['files']:
        data, labels = [(source / f"{f['kind']}.{ext}").read_bytes() for ext in ('bin','wdl')]
        if [sha256(x).hexdigest() for x in (data,labels)] != [f['diagrams'],f['outcomes']]:
            raise ValueError('Unexpected labels or inputs')
        for i in range(len(labels)//5):
            label = labels[5*i:5*i+5]
            if label[1:3] != bytes((4,2)):
                continue
            row = data[8*i:8*i+8]
            if row in skip or row >= mirror(row):
                continue
            if row in seen:
                raise ValueError('Repeat')
            seen.add(row)
            yield row,label


def evaluate(source, trial):
    binaries = [source/'clean-uci',source/'trial-uci',trial]
    hashes = list(map(digest,binaries))
    if (hashes[:2] != json.loads((ROOT/'promotions.json').read_text())['engines']
            or hashes[::2] != json.loads((HERE/'recheck.json').read_text())['engines']):
        raise ValueError('Expected default, passer trial and continuation trial in order')
    for line in (ROOT/'syzygy.sha256').read_text().splitlines():
        expected, file = line.split()
        if digest(source/'syzygy'/file) != expected:
            raise ValueError(file)
    sample = list(remaining(source))
    print(len(sample),'traps',file=sys.stderr,flush=True)
    labels = Counter()
    records = []
    activity = sha256()
    with ExitStack() as stack:
        tb = stack.enter_context(chess.syzygy.open_tablebase(str(source/'syzygy')))
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(path.resolve()),timeout=90)) for path in binaries]
        for p in players:
            configure(p)
        for i,(row,label) in enumerate(sample):
            b,key = diagram(row)
            fen,wdl = compare(tb,row,label)
            answers = [proof(p,b,4000) for p in players]
            outcome = ''.join({0:'L',2:'D',4:'W'}[wdl[a['move']]] for a in answers)
            labels[outcome] += 1
            record = dict(fen=fen,key=key.uci(),wdl=wdl,results=answers,outcome=outcome)
            activity.update(json.dumps(record,sort_keys=True).encode())
            if len(set(outcome))>1:
                records.append([i,outcome,*[a['move'] for a in answers]])
            if (i+1)%500 == 0:
                print(i+1,labels,file=sys.stderr,flush=True)
    return dict(engines=hashes,nodes=4000,positions=len(sample),totals=labels,
                wins=[sum(n for label,n in labels.items() if label[i]=='W') for i in range(3)],
                sample=sha256(b''.join(row for row,_ in sample)).hexdigest(),
                signature=activity.hexdigest(),differences=records)


if __name__=='__main__':
    print(json.dumps(evaluate(*map(Path,sys.argv[1:])),indent=2))
