"""Audit three fixed turns per game including bad positions and missing turns."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path
import sys,json,chess.pgn,chess.engine
from common import HERE,load,require,digest
from delay import configure,search,check

TAG='pressure-external'
TURNS=(4,8,12)
PROBE=150000
LIMIT=240000
KEYS=load(HERE/'lock.json')['engines'][:3]

def cases(where):
    log=where/(TAG+'.jsonl')
    pgn=where/(TAG+'.pgn')
    rows=[json.loads(k) for k in log.read_text().splitlines()]
    require(rows[0]['engine_sha256']==KEYS[1:] and rows[-1]['complete'] and len(rows)==14)
    if (where/'matches.json').exists():
        hdr=load(where/'matches.json')[TAG]
        require(digest(log)==hdr['log_sha256'] and digest(pgn)==hdr['pgn_sha256'])
    with pgn.open() as f:
        for k,row in enumerate(rows[1:-1],1):
            require(k-1==row['index'])
            for loggame in row['games']:
                g=chess.pgn.read_game(f)
                require(g and not g.errors and int(g.headers['Round'])==k)
                white=g.headers['White'].startswith('gma-engine-')
                require(white==(loggame['white']==0))
                b=g.board()
                moves=list(g.mainline_moves())
                require([m.uci() for m in moves]==(row['opening']+' '+loggame['moves']).split())
                for i,m in enumerate(moves):
                    if i>=16 and b.turn==white and ((i-16)//2+1) in TURNS:
                        mat=sum(w*(len(b.pieces(t,white))-len(b.pieces(t,not white)))
                                for t,w in enumerate((1,3,3,5,9),1))
                        yield b.copy(),dict(round=k,white=white,ply=i+1,turn=(i-16)//2+1,
                            fen=b.fen(),material=mat,actual=b.san(m),clock_nodes=loggame['search'][i-16][0])
                    b.push(m)
        require(chess.pgn.read_game(f) is None)

def choices(item,probes):
    return sorted({item['actual'],*(x['choice'] for x in probes)})

def run(where,paths):
    require(list(map(digest,paths))==KEYS)
    positions=list(cases(where))
    def one(part):
        out=[]
        with ExitStack() as stack:
            engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=240)) for p in paths]
            for i,e in enumerate(engines):
                r=configure(e,i==2)
                if i==2:require(r==load(HERE.parent/'rookwins/verified.json')['reference'])
            for idx in range(part,len(positions),3):
                b,item=positions[idx]
                probes=[search(e,b,n) for e,n in zip(engines,(PROBE,PROBE,LIMIT),strict=True)]
                forced=[search(engines[-1],b,LIMIT,m) for m in choices(item,probes)]
                out.append((idx,dict(item=item,probes=probes,forced=forced)))
        return out
    with ThreadPoolExecutor(3) as pool:
        records=[v for batch in pool.map(one,range(3)) for v in batch]
    return dict(pgn=digest(where/(TAG+'.pgn')),engines=KEYS,rows=[v for _,v in sorted(records)])

def audit(where,x):
    require(x['pgn']==digest(where/(TAG+'.pgn')) and x['engines']==KEYS)
    records=[]
    for (b,item),row in zip(cases(where),x['rows'],strict=True):
        require(item==row['item'])
        probes=row['probes']
        for t,n in zip(probes,(PROBE,PROBE,LIMIT),strict=True):check(b,t,n)
        forced=row['forced']
        require([v['choice'] for v in forced]==choices(item,probes))
        for t in forced:check(b,t,LIMIT)
        scores={t['choice']:t['score'] for t in forced}
        parent,trial,ref=probes
        record=dict(**item,parent=parent['choice'],trial=trial['choice'],reference=ref['choice'],
            estimates=[t['score'] for t in probes],scores=scores)
        record['mate']=any(abs(z)>=4000 for z in [*record['estimates'],*scores.values()])
        record['delta']=scores[trial['choice']]-scores[parent['choice']]
        record['gap']=scores[ref['choice']]-scores[item['actual']]
        records.append(record)
    def summary(group):
        usable=[r for r in group if not r['mate']]
        return dict(count=len(group),mate=len(group)-len(usable),material_level_or_ahead=sum(r['material']>=0 for r in group),
            trailing_150=sum(r['estimates'][2]<=-150 for r in group),
            ahead_but_trailing=sum(r['material']>=0 and r['estimates'][2]<=-150 for r in group),
            compact_optimistic=sum(r['estimates'][1]>=0 and r['estimates'][2]<=-150 for r in group),
            changed=sum(r['parent']!=r['trial'] for r in group),
            better=sum(r['delta']>0 for r in usable),worse=sum(r['delta']<0 for r in usable),
            delta_total=sum(r['delta'] for r in usable),gap_100=sum(r['gap']>=100 for r in usable))
    return dict(turns={str(t):summary([r for r in records if r['turn']==t]) for t in TURNS},
        all=summary(records),rows=records)

if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(HERE,load(HERE/'fixed.json')),indent=2))
    else:
        source,*exes=map(Path,sys.argv[1:])
        evidence=run(source,exes)
        audit(source,evidence)
        print(json.dumps(evidence,separators=(',',':')))
