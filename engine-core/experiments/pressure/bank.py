"""Exact solution matches and all changed hits, using the unchanged benchmark keys."""
from pathlib import Path
import sys,json,hashlib,chess

p=Path(__file__).resolve().parent
bank=p.parents[2]/'assets/problems.json'
def get(name):return json.loads((p/name).read_text())
def check(v):
    if not v:raise ValueError('bank mismatch')
def bankreport():
    bench={r[1]:r for r in json.loads(bank.read_text()) if r[4]!='mateIn1'}
    check(len(bench)==1279)
    quiet=set()
    ids=set()
    for fen,(key,_,sol,*_) in bench.items():
        b=chess.Board(fen)
        mv=b.parse_uci(sol[0])
        check(key not in ids)
        ids.add(key)
        if not (b.gives_check(mv) or b.is_capture(mv) or mv.promotion):
            quiet.add(key)
    check(len(quiet)==279)
    results=[]
    for suffix,n in [('bank',10000),('deep',60000)]:
        hits=[]
        for tag,sha in zip(['parent','compact'],get('lock.json')['engines'][:2],strict=True):
            r=get(tag+'-'+suffix+'.json')
            check(r['bank']==hashlib.sha256(bank.read_bytes()).hexdigest() and sha==r['binary'])
            check(r['requested_nodes']==n and r['max_nodes']<=n and r['positions']==len(bench))
            h=set(r['hits'])
            check(len(h)==len(r['hits'])==r['correct'] and h<=ids)
            hits.append(h)
        a,b=hits
        results.append(dict(nodes=n,score=[len(a),len(b)],quiet=[len(a&quiet),len(b&quiet)],
                gained=sorted(b-a),lost=sorted(a-b),quiet_gains=sorted((b-a)&quiet),quiet_losses=sorted((a-b)&quiet)))
    return dict(positions=len(ids),quiet=len(quiet),budgets=results)
if __name__=='__main__':print(json.dumps(bankreport(),indent=2))
