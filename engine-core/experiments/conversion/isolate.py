"""Replay all term subsets at six budgets. Check endpoints against the frozen engines."""
from contextlib import ExitStack
import sys,os,json
import chess.engine
from pathlib import Path
from verify import here, require, digest
from review import analyze


def replay(cf,combo,select):
    builds=json.loads((here/'deeper-builds.json').read_text())
    require(digest(cf)==builds['history'] and digest(combo)==builds['combined'])
    changed=json.loads((here/'deeper-bank.json').read_text())
    ids=changed['loss_both']+changed['gain_both']+['06O8q']
    source=json.loads((here.parents[2]/'assets/problems.json').read_text())
    by_id={p[0]:p for p in source if p[4]!='mateIn1'}
    rows=[]
    budgets=[10000,20000,40000,80000,160000,320000]
    with ExitStack() as group:
        def engine(path,mask):
            return group.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120,
                                        env=dict(os.environ,CF_TERMS=str(mask))))
        control,combined=engine(cf,0),engine(combo,7)
        engines=[engine(select,mask) for mask in range(8)]
        for key in ids:
            _,fen,target,*_=by_id[key]
            b=chess.Board(fen)
            series=[]
            for budget in budgets:
                results=[analyze(e,b,budget) for e in engines]
                require(results[0]==analyze(control,b,budget))
                require(results[7]==analyze(combined,b,budget))
                correct=[i for i,r in enumerate(results) if r['move']==target[0]]
                series.append(dict(nodes=budget,matches=correct,moves=[r['san'] for r in results],
                                   scores=[r['score'] for r in results],depths=[r['depth'] for r in results]))
            rows.append(dict(key=key,fen=fen,target=b.san(b.parse_uci(target[0])),series=series))
            print(key,[s['matches'] for s in series],file=sys.stderr,flush=True)
    return dict(diagnostic=digest(select),bits=['attacked pieces','king zone','passers'],rows=rows)


if __name__=='__main__':
    print(json.dumps(replay(*map(Path,sys.argv[1:])),indent=2))
