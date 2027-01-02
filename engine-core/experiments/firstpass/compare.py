"""Check the chosen release driver's actual expired replies against the recorded scan outputs."""
import json
from pathlib import Path
import subprocess
import sys

from doubled import HERE, diagram, digest, load, require


def check(work):
    keys=load(HERE/'keys.json')
    scores=load(HERE/'answers.json')
    keep=(work/'keep.txt').read_text().strip()
    require(keep in ('False','True') and scores['keys']==digest(HERE/'keys.json'))
    driver=work/'trial/target/release/budget'
    desired={bytes.fromhex(k):None for k in keys['keys']}
    start=2 if keep=='True' else 0
    for s in scores['streams']:
        k=s['piece']
        raw=work/'doubled'/f'{k}.bin'
        moves=work/'responses'/f'{k}.moves'
        require(digest(raw)==s['input'] and digest(moves)==s['answers'])
        data=raw.read_bytes()
        values=moves.read_bytes()
        for i in range(len(data)//10):
            key=data[10*i:10*i+10]
            if key in desired:
                desired[key]=values[4*i+start:4*i+start+2]
    positions=[diagram(k)[0] for k in desired]
    inputs=''.join(b.fen()+'\n' for b in positions)
    replies=subprocess.check_output([driver],input=inputs,text=True).splitlines()
    answers=0
    for (k,wanted),b,reply in zip(desired.items(),positions,replies,strict=True):
        m=b.parse_uci(reply.split()[1])
        require(bytes([m.from_square,m.to_square])==wanted)
        answers+=wanted==k[6:8]
    require(len(replies)==keys['sample']==scores['checked_sample'])
    return dict(budget=digest(driver),tie=keep=='True',sample=len(replies),solved=answers)


if __name__=='__main__':
    print(json.dumps(check(Path(sys.argv[1])),indent=2))
