"""A selected tactical miss in the previous study, with full game history."""
from pathlib import Path
from contextlib import ExitStack
import sys,chess.engine,json
from diagnose import HERE,digest,check,configure,load,require,search,cases

N=2000000
LINES=['e5','e5 Bc4','e5 Bxa6','Nd5','Nd5 Bc4']


def evaluate(files=None,raw=None):
    b,info=next((b,r) for b,r in cases() if r['round']==27 and r['color']=='black')
    data=load(HERE/'observations.json')
    entry=next(v for v in data['positions'] if v['fen']==b.fen())
    require(info['played']=='e5' and info['nodes']==18688 and info['ply']==24)
    out=dict(plan=digest(HERE/'LINE.md'),probes=digest(HERE/'observations.json'),
             initial=b.fen(),reference=[],budgets=[])
    with ExitStack() as stack:
        if files:
            require(list(map(digest,files))==data['engines'])
            sf,*players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(f.resolve()),timeout=240))
                         for f in files]
            require(configure(sf,True)==load(HERE/'verified.json')['reference'])
            for e in players:configure(e)
        for i,line in enumerate(LINES):
            x=b.copy()
            for move in line.split():x.push_san(move)
            if files:
                v=sf.analyse(x,chess.engine.Limit(nodes=N),game=object())
                result=dict(used=v['nodes'],depth=v['depth'],black=v['score'].black().score(mate_score=5000),
                            pv=[m.uci() for m in v['pv']])
            else:
                result=raw['reference'][i]['result']
            require(N<=result['used']<N+50000 and result['depth']>0 and result['pv'])
            y=x.copy()
            moves=[y.push_uci(m) for m in result['pv']]
            out['reference'].append(dict(line=line,fen=x.fen(),result=result,san=x.variation_san(moves)))
        for i,n in enumerate([18688,37376,74752,149504,299008,598016,600000]):
            if n in (18688,600000):
                answers=entry['moves'][int(n==600000)]
            elif files:
                answers=[search(p,b,n) for p in players]
            else:
                answers=raw['budgets'][i]['answers']
            require(len(answers)==3)
            for ans in answers:
                check(b,ans,n)
                require(0<ans['used']<=n)
            out['budgets'].append(dict(nodes=n,answers=answers))
    if not files:require(out==raw)
    return out


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        output=evaluate(raw=load(HERE/'bishop.json'))
    else:
        output=evaluate(files=list(map(Path,sys.argv[1:])))
    print(json.dumps(output,indent=2))
