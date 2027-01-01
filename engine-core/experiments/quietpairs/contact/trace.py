"""Compare depth and reply treatment on all ten fixed witnesses. No timed games."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os,sys,json
import chess.engine
from build import EXP,HERE

Q=EXP/'quietpairs'
sys.path.insert(0,str(Q))
import revisit
from revisit import load,digest,require,cases,search,check,configure,LIMIT

NAMES=('firstpass','quietpairs')
FOCUS=11


def batch(name):
    binary=HERE/name/'target/release/uci'
    prior=load(Q/'revisit.json')
    require(revisit.audit(prior)==load(Q/'confirmed.json'))
    games=load(Q/'early.json')['rows']
    scratch=HERE.parent/'castle'
    origin=load(scratch/'moves.json')[NAMES.index(name)]
    require(origin['binary']==digest(scratch/name/'target/release/uci'))
    require(origin['source']==digest(Q/'revisit.json'))
    rows=[]
    for (b,item),r,base in zip(cases(),prior['rows'],origin['rows'],strict=True):
        require(r['item']==item)
        game=item['game']
        known=r['old'] if name=='firstpass' else games[game-1]['deep'][-1]
        can=any(b.is_castling(m) for m in b.legal_moves)
        if game==FOCUS:
            require(item['rd']==30 and item['ply']==22 and b.is_castling(b.parse_san(item['played'])))
        result=dict(game=game,can_castle=can,nodes=item['nodes'],move=item['played'],depth=item['depth'])
        require(base['game']==game and base['deep']==known and base['nodes']==item['nodes'])
        result.update(plain=base['plain'],deep=base['deep'])
        if game==FOCUS:
            result['plain_trace']=base['plain_trace']
        for mode in ('reply',):
            env=dict(os.environ)
            for k in ('CF_TRACE','CF_REPLIES'):
                env.pop(k,None)
            path=HERE/f'{name}-{game}-{mode}.txt'
            if mode=='reply':
                env['CF_REPLIES']='1'
            if game==FOCUS:
                env['CF_TRACE']='1'
            with path.open('x') as dst,chess.engine.SimpleEngine.popen_uci(
                    str(binary),stderr=dst,timeout=180,env=env) as e:
                configure(e)
                if game==FOCUS:
                    run=search(e,b,LIMIT)
                    check(b,run,LIMIT)
                    result['reply_deep']=run
                line=search(e,b,item['nodes'])
                check(b,line,item['nodes'])
                require(line['used']<=item['nodes'])
            result[mode]=line
            if game==FOCUS:
                result[mode+'_trace']=digest(path)
            else:
                require(path.stat().st_size==0)
        if not can:
            require(result['plain']==result['reply'])
        rows.append(result)
        print(name,game,can,result['plain']['choice'],result['reply']['choice'],file=sys.stderr,flush=True)
    return dict(binary=digest(binary),engine=name,source=digest(Q/'revisit.json'),rows=rows)


def parse(name,mode,d):
    path=(HERE if mode=='reply' else HERE.parent/'castle')/f'{name}-{FOCUS}-{mode}.txt'
    require(d[mode+'_trace']==digest(path))
    source=chess.Board(next(t['item']['fen'] for t in load(Q/'revisit.json')['rows'] if t['item']['game']==FOCUS))
    require(source.fen()==next(t['fen'] for t in load(Q/'confirmed.json')['rows'] if t['game']==FOCUS))
    pv=[]
    castles=[]
    replies=[]
    for text in path.read_text().splitlines():
        ty,*fields=text.split()
        if ty=='P':
            n,dep,v=map(int,fields[:3])
            if dep==1 and pv:
                break
            require(dep==len(pv)+1)
            line=source.copy()
            seq=[]
            for token in fields[3:]:
                m=line.parse_uci(token)
                seq.append(line.san(m))
                line.push(m)
            pv.append([n,dep,v,seq[:5]])
        else:
            require(ty=='T')
            n,ply,dep,rank,fr,to,priority,reduce,a,beta,value,child=map(int,fields)
            if ply==0:
                if fr==chess.E8 and to==chess.C8:
                    answer=chess.square_name(child&63)+chess.square_name((child>>6)&63) if child else None
                    castles.append([n,dep,rank,reduce,a,beta,value,answer])
            elif fr==chess.A3 and to==chess.B5:
                replies.append([n,dep,rank,reduce,a,beta,value])
    deep=d['deep' if mode=='plain' else 'reply_deep']
    require(len(pv)==deep['depth'] and pv[-1][2:3]==[deep['score']] and pv[-1][3][0]==deep['choice'])
    completed=[x for x in pv if x[0]<=d['nodes']][-1]
    require(completed[1]==d[mode]['depth'] and completed[3][0]==d[mode]['choice'])
    return dict(lines=pv,castles=castles,knight=replies)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result={}
        for table in load(HERE/'moves.json'):
            r=next(r for r in table['rows'] if r['game']==FOCUS)
            result[table['engine']]={mode:parse(table['engine'],mode,r) for mode in ('plain','reply')}
    else:
        with ThreadPoolExecutor(max_workers=2) as pool:
            result=list(pool.map(batch,NAMES))
    print(json.dumps(result,indent=2))
