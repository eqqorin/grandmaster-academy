"""Exactly match two native UCI builds, keeping the full move sequence and score."""
from pathlib import Path
import chess.engine
import json
import hashlib
import sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'initiative'))
from check import positions
from retry import positions as later_positions
from concurrent.futures import ThreadPoolExecutor

def compare(path):
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as cf:
        hits=0
        rows=[]
        def run(b,n):
            info=cf.analyse(b,chess.engine.Limit(nodes=n),game=object())
            line=[m.uci() for m in info['pv']]
            if info['depth']<=0 or not 0<info['nodes']<=n:
                raise ValueError('Incomplete search')
            rows.append([b.fen(),info['nodes'],info['depth'],str(info['score'].relative),line])
            return line[0]
        data=json.loads((here.parents[2]/'assets/problems.json').read_text())
        bank={p[1]:p[2][0] for p in data if p[4]!='mateIn1'}
        if len(bank)!=1279:
            raise ValueError('Tactical bank has changed')
        for fen,answer in bank.items():
            hits+=run(chess.Board(fen),10000)==answer
        for case,b in positions():
            run(b,case['nodes'])
        for b,(nodes,_),_ in later_positions():
            run(b,nodes)
        return hits,rows

if __name__=='__main__':
    paths=list(map(Path,sys.argv[1:]))
    with ThreadPoolExecutor(2) as pool:
        (old_hits,old),(new_hits,new)=pool.map(compare,paths)
    mismatches=[(x,y) for x,y in zip(old,new,strict=True) if x!=y]
    if mismatches:
        raise ValueError((len(mismatches),mismatches[:1]))
    print(json.dumps(dict(positions=len(new),tactics=1279,correct=new_hits,regressions=0,
                     signatures=hashlib.sha256(json.dumps(new).encode()).hexdigest()),indent=2))
