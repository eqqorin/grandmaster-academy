"""Recheck every changed choice with a large signed gap at the deepest diagnostic budget."""
from contextlib import ExitStack
from pathlib import Path
import sys,json
import chess.engine
from examples import HERE,OLD,digest,load,require
from diagnostic import configure,check,search,verify,inputs
import deep

LIMIT=deep.LIMIT


def cases():
    data=load(HERE/'diagnostic.json')
    gaps=load(HERE/'gaps.json')
    require(gaps==verify(data) and gaps['results'][-1]['nodes']==600000)
    wanted={(x['rd'],x['ply']):x for x in gaps['results'][-1]['changes']
            if max(abs(x['gain']),x['old_gap'],x['trial_gap'])>=75}
    cached=load(OLD/'deep.json')
    deep.verify(cached)
    for board,row in inputs():
        k=row['item']['rd'],row['item']['ply']
        if k in wanted:
            earlier=next((s for s in cached if s['case']==row['item']),None)
            yield board,row['item'],wanted.pop(k),earlier
    require(not wanted)


def choices(r,old,trial,ref):
    return sorted({r['old'],r['trial'],r['reference'],old['choice'],trial['choice'],ref['choice']})


def run(parent,trial,ref):
    s=load(HERE/'screen.json')
    require([digest(e) for e in [parent,trial,ref]]==[s['engines'][i] for i in (3,1,2)])
    with ExitStack() as stack:
        a,b,c=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=180))
               for p in (parent,trial,ref)]
        configure(a)
        configure(b)
        require(configure(c,True)==load(OLD/'verified.json')['reference'])
        for board,item,r,earlier in cases():
            old=earlier['cf'] if earlier else search(a,board,LIMIT)
            new=search(b,board,LIMIT)
            free=earlier['sf'] if earlier else search(c,board,LIMIT)
            cache={s['choice']:s for s in earlier['forced']} if earlier else {}
            lines=[cache[m] if m in cache else search(c,board,LIMIT,m) for m in choices(r,old,new,free)]
            yield dict(item=item,old=old,new=new,free=free,forced=lines)


def audit(records):
    out=[]
    for (board,item,r,earlier),record in zip(cases(),records,strict=True):
        require(record['item']==item)
        a,b,c=[record[k] for k in ('old','new','free')]
        if earlier:
            require(earlier['cf']==a and earlier['sf']==c)
        for s in (a,b,c):
            check(board,s,LIMIT)
        require(max(a['used'],b['used'])<=LIMIT)
        scores={}
        for m,line in zip(choices(r,a,b,c),record['forced'],strict=True):
            check(board,line,LIMIT)
            require(line['choice']==m)
            if earlier:
                require(all(s==line for s in earlier['forced'] if s['choice']==m))
            scores[m]=line['score']
        x,y,z=a['choice'],b['choice'],c['choice']
        out.append(dict(rd=item['rd'],ply=item['ply'],reference=z,old=x,trial=y,
                        old_gap=scores[z]-scores[x],trial_gap=scores[z]-scores[y],
                        previous_gain=r['gain'],rechecked=scores[r['trial']]-scores[r['old']],
                        gain=scores[y]-scores[x],scores=scores))
    return dict(previous=digest(HERE/'gaps.json'),cache=digest(OLD/'deep.json'),budget=LIMIT,results=out)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'confirm.json')),indent=2))
    else:
        result=list(run(*map(Path,sys.argv[1:])))
        audit(result)
        print(json.dumps(result,indent=2))
