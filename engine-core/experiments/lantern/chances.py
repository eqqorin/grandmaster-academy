"""Use individual game histories, including all turns after the shared opening."""
from pathlib import Path
from contextlib import ExitStack
import json,sys,chess.pgn,chess.engine
HERE=Path(__file__).resolve().parent
OLDER=HERE.parent/'invasion'
sys.path.insert(0,str(OLDER))
from delay import configure,search,check,require,digest,load

SHORT=20000
LONG=250000
FINAL=2400000
LOCAL=600000
FORCED=1200000


def games(folder):
    path=folder/'lantern-external.pgn'
    logs=path.with_suffix('.jsonl')
    header,*pairs,footer=map(json.loads,logs.read_text().splitlines())
    lock=load(HERE/'lock.json')
    require(footer['complete'] and header['engine_sha256']==lock['engines'][1:3])
    require(len(pairs)==8 and header['offset']==20 and header['full_reference'])
    if folder==HERE:
        proof=load(HERE/'matches.json')['lantern-external']
        require(proof['pgn_sha256']==digest(path) and proof['log_sha256']==digest(logs))
    with path.open() as f:
        for i,pair in enumerate(pairs,20):
            require(i==pair['index'] and len(pair['games'])==2)
            for row in pair['games']:
                game=chess.pgn.read_game(f)
                require(game and not game.errors)
                b=game.board()
                moves=list(game.mainline_moves())
                require([m.uci() for m in moves[:16]]==pair['opening'].split())
                require([m.uci() for m in moves[16:]]==row['moves'].split())
                white=row['white']==0
                require(white==game.headers['White'].startswith('gma-engine'))
                require(str(i+1)==game.headers['Round'])
                turns=[]
                for j,m in enumerate(moves):
                    if j>=16 and b.turn==white:
                        turns.append((b.copy(),b.san(m)))
                    b.push(m)
                require(turns and len(turns)==len(row['elapsed_ms'][0]))
                yield dict(round=i+1,color='white' if white else 'black'),turns
        require(chess.pgn.read_game(f) is None)


def study(folder,files=None,raw=None):
    ids=load(HERE/'lock.json')['engines']
    sfid,baseid=ids[2],ids[0]
    new=digest(files[-1]) if files else load(HERE/'observations.json')['binary']
    out=dict(plan=digest(HERE/'CHANCES.md'),pgn=digest(folder/'lantern-external.pgn'),
             log=digest(folder/'lantern-external.jsonl'),binaries=[sfid,baseid,new],
             scan=[],final=[])
    peaks=[]
    selection=[]
    confirmed=[]
    total=0
    with ExitStack() as stack:
        if files:
            require([digest(p) for p in files]==out['binaries'])
            sf,base,capture=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=240)) for p in files]
            require(configure(sf,True)==load(OLDER/'verified.json')['reference'])
            configure(base)
            configure(capture)
        for i,(desc,turns) in enumerate(games(folder)):
            if files:
                probes=[search(sf,b,SHORT) for b,m in turns]
            else:
                probes=raw['scan'][i]['probes']
            for (b,m),result in zip(turns,probes,strict=True):
                check(b,result,SHORT)
                total+=1
            best=max(range(len(probes)),key=lambda j:probes[j]['score'])
            b,played=turns[best]
            deep=search(sf,b,LONG) if files else raw['scan'][i]['deep']
            check(b,deep,LONG)
            peaks.append(dict(**desc,ply=b.ply()+1,played=played,
                              short=probes[best]['score'],deep=deep['score']))
            out['scan'].append(dict(**desc,probes=probes,peak=best,deep=deep))
            selection.append((i,b,played,probes[best],deep))
        for j,(i,b,played,first,deep) in enumerate(sorted(selection,key=lambda v:(-v[4]['score'],v[0]))[:4]):
            if files:
                searches=[search(sf,b,FINAL),search(base,b,LOCAL),search(capture,b,LOCAL)]
            else:
                searches=raw['final'][j]['searches']
            for s,n in zip(searches,[FINAL,LOCAL,LOCAL],strict=True):
                check(b,s,n)
                if n==LOCAL:require(s['used']<=LOCAL)
            names=sorted({played,first['choice'],deep['choice'],*(s['choice'] for s in searches)})
            forced=[search(sf,b,FORCED,m) for m in names] if files else raw['final'][j]['forced']
            require(names==[s['choice'] for s in forced])
            for s in forced:check(b,s,FORCED)
            out['final'].append(dict(game=i,searches=searches,forced=forced))
            ref,old,new=searches
            scores={s['choice']:s['score'] for s in forced}
            confirmed.append(dict(**peaks[i],reference=ref['choice'],score=ref['score'],
                        control=old['choice'],capture=new['choice'],forced=scores,
                        difference=scores[ref['choice']]-scores[played]))
    if not files:
        require(raw==out and total==load(HERE/'matches.json')['lantern-external']['turns'][0])
    return out,dict(turns=total,peaks=peaks,final=confirmed)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(study(HERE,raw=load(HERE/'chances.json'))[1],indent=2))
    else:
        print(json.dumps(study(Path(sys.argv[1]),list(map(Path,sys.argv[2:])))[0],separators=(',',':')))
