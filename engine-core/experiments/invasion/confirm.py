"""Score all alternatives including third moves without cherry-picking a success."""
from loss import games,evaluate,load,HERE,require,digest,search,check,configure,Path
import sys,json,chess.engine
from contextlib import ExitStack

N=2400000


def trial(files=None,data=None):
    early=load(HERE/'early.json')
    verified=evaluate(data=early)[1]
    indexed={v['game']:v for v in verified['rows']}
    ids=early['binaries']
    result=dict(early=digest(HERE/'early.json'),engines=ids[:2],rows=[])
    summary=[]
    with ExitStack() as stack:
        if files:
            require([digest(x) for x in files]==ids[:2])
            sf,control=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(x.resolve()),timeout=240)) for x in files]
            require(configure(sf,True)==load(HERE/'verified.json')['reference'])
            configure(control)
        else:
            rows=iter(data['rows'])
        for i,cases in games():
            if i+1 not in indexed:continue
            row=indexed[i+1]
            b,played=cases[len(early['games'][i])-1]
            require(row['played']==played and b.ply()+1==row['ply'])
            if files:
                c=search(control,b,N)
                ref=search(sf,b,N)
            else:
                c,ref,tests=next(rows)
            for a in (c,ref):check(b,a,N)
            require(c['used']<=N)
            names=sorted({played,row['alternative'],*row['choices'],c['choice'],ref['choice']})
            if files:tests=[search(sf,b,N,m) for m in names]
            require(names==[a['choice'] for a in tests])
            for a in tests:check(b,a,N)
            result['rows'].append([c,ref,tests])
            scores={a['choice']:a['score'] for a in tests}
            best=max(scores.values())
            alt=scores[row['alternative']]
            summary.append(dict(**row,control_deeper=c['choice'],reference_deeper=ref['choice'],
                                scores=scores,still_confirmed=alt>=-60 and alt-scores[played]>=100,
                                gaps=[best-scores[m] for m in row['choices']+[c['choice']]]))
    if not files:require(result==data)
    return result,summary


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(trial(data=load(HERE/'confirmation.json'))[1],indent=2))
    else:
        print(json.dumps(trial(files=list(map(Path,sys.argv[1:])))[0],separators=(',',':')))
