"""Offline pilot on 96 preselected decisions. Preserve failed cases and every retry."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import chess.engine,chess.pgn,sys,json
from critical import HERE,require,load,digest,check,configure,search,critical
from contextlib import ExitStack
LIMITS=(150000,600000)
DEEP=LIMITS+(2400000,8000000)
SETS=['dispatch','priority','quietpairs','rookwins']
BASE=load(HERE/'lock.json')['engines']
STUDY=Path(__file__).resolve().parent
D=Path(sys.argv[1]).resolve() if __name__=='__main__' and not sys.argv[1].startswith('--') else STUDY

def data():
    for name in SETS:
        p=HERE.parent/name
        log=load(p/'early.json')
        tag=name+'-external'
        path=p/(tag+'.pgn')
        sha=digest(path)
        require(sha==log['pgn']==load(p/'matches.json')[tag]['pgn_sha256'])
        require(len(log['rows'])==24)
        with path.open() as f:
            for j,r in enumerate(log['rows']):
                g=chess.pgn.read_game(f)
                require(g and not g.errors)
                white=g.headers['White'].startswith('gma-engine-')
                info=r['game']
                require(info['game']==j+1 and info['round']==int(g.headers['Round']) and white==(info['color']=='white'))
                b=g.board()
                count=0
                cases=[]
                for m in g.mainline_moves():
                    if b.ply()>=16 and b.turn==white:
                        if count>=10: break
                        line=r['scans'][count]
                        require(line[1]['choice']==b.san(m))
                        for t in line: check(b,t,24000)
                        cases.append((b.copy(),line[0]['score']-line[1]['score']))
                        count+=1
                    b.push(m)
                require(count==len(r['scans']))
                q=max(range(count),key=lambda k:cases[k][1])
                b=cases[q][0]
                for line in r['deep']:check(b,line,line['requested'])
                yield dict(name=name,game=j+1,ply=b.ply()+1,fen=b.fen(),pgn=sha),b
            require(chess.pgn.read_game(f) is None)

def suite():
    games=list(data())
    require(len(games)==96)
    item,b=games[72+8]
    require(b.fen()==critical()[1].fen())
    return games

def session(stack,exe,sf=False):
    proc=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=300))
    cfg=configure(proc,sf)
    if sf:require(cfg==load(HERE/'verified.json')['reference'])
    return proc

def probe(e,b,n,m=None):
    t=search(e,b,n,m)
    check(b,t,n)
    return t

def direct(engines):
    _,b,_=critical()
    child=b.copy()
    for m in 'Bxg7 Rg8 Qxh7 O-O-O gxf3'.split():child.push_san(m)
    def one(i):
        with ExitStack() as s:
            e=session(s,engines[i])
            # Reuse 150k and 600k from screen at the shared White root.
            return dict(white=[probe(e,b,n) for n in DEEP[2:]],black=[probe(e,child,n) for n in DEEP])
    with ThreadPoolExecutor(2) as pool:
        trials=list(pool.map(one,[0,1]))
    return dict(fens=[b.fen(),child.fen()],trials=trials)

def test(paths):
    shas=list(map(digest,paths))
    require(shas[0]==BASE[0] and shas[2]==BASE[2] and len(set(shas))==3)
    games=suite()
    def group(n):
        with ExitStack() as stack:
            engines=[session(stack,x,i==2) for i,x in enumerate(paths)]
            for idx in range(n,len(games),3):
                item,b=games[idx]
                f=D/('pilot-%02d.json'%idx)
                if f.exists():
                    record=load(f)
                    require(record['case']==item and record['hashes']==shas)
                    continue
                tested=[[probe(e,b,k) for e in engines[:2]] for k in LIMITS]
                options=sorted({t['choice'] for pair in tested if pair[0]['choice']!=pair[1]['choice'] for t in pair})
                forced={m:probe(engines[2],b,240000,m) for m in options}
                with f.open('x') as out:
                    json.dump(dict(case=item,hashes=shas,tested=tested,forced=forced),out)
    with ThreadPoolExecutor(4) as pool:
        focus=pool.submit(direct,paths)
        shards=[pool.submit(group,k) for k in range(3)]
        f=D/'focus.json'
        with f.open('x') as out: json.dump(dict(hashes=shas,**focus.result()),out,indent=2)
        for task in shards: task.result()

def audit(evidence):
    games=suite()
    focus=evidence['focus']
    require(len(evidence['rows'])==len(games))
    require(len(focus['trials'])==2)
    root=critical()[1]
    child=root.copy()
    for m in 'Bxg7 Rg8 Qxh7 O-O-O gxf3'.split(): child.push_san(m)
    require(focus['fens']==[root.fen(),child.fen()])
    hashes=focus['hashes']
    require(hashes[0]==BASE[0] and hashes[2]==BASE[2] and len(set(hashes))==3)
    require(hashes[1]=='ae6610c6d3a36092e4cd604e931717b9e9175debf4e9f6616083ab997ca34b63')
    rows=[]
    for i,(item,b) in enumerate(games):
        record=evidence['rows'][i]
        require(record['case']==item and record['hashes']==hashes)
        choices=set()
        for n,pair in zip(LIMITS,record['tested'],strict=True):
            require(len(pair)==2)
            for t in pair:
                check(b,t,n)
                require(t['used']<=n)
            if pair[0]['choice']!=pair[1]['choice']: choices.update(t['choice'] for t in pair)
        require(set(record['forced'])==choices)
        for m,v in record['forced'].items():
            require(m==v['choice'])
            check(b,v,240000)
        rows.append(record)
    out=[]
    for j,n in enumerate(LIMITS):
        delta=[]
        mates=[]
        for r in rows:
            a,b=[k['choice'] for k in r['tested'][j]]
            if a==b: continue
            sa,sb=[r['forced'][k]['score'] for k in [a,b]]
            if max(abs(sa),abs(sb))>=4000:mates.append([r['case'],sa,sb])
            else:delta.append(sb-sa)
        out.append(dict(nodes=n,changed=len(delta)+len(mates),mate=mates,improved=sum(x>0 for x in delta),worse=sum(x<0 for x in delta),tied=delta.count(0),total=sum(delta),mean_96=sum(delta)/96 if not mates else None,range=[min(delta),max(delta)] if delta else None))
    for t in focus['trials']:
        for fen,key,limits in zip(focus['fens'],['white','black'],[DEEP[2:],DEEP],strict=True):
            for n,v in zip(limits,t[key],strict=True): check(chess.Board(fen),v,n)
    return dict(hashes=hashes,rows=len(rows),budgets=out,focus=[dict(white=[t['choice'] for t in [p[i] for p in rows[80]['tested']]+r['white']],black=[t['choice'] for t in r['black']]) for i,r in enumerate(focus['trials'])])

if __name__=='__main__':
    if sys.argv[1]=='--validate':print(len(suite()))
    else:
        if sys.argv[1]=='--audit':
            evidence=load(STUDY/'sample.json')
        else:
            if sys.argv[1]!='--pack':
                D.mkdir()
                test(list(map(Path,sys.argv[2:])))
            else:
                D=Path(sys.argv[2]).resolve()
            evidence=dict(focus=load(D/'focus.json'),rows=[load(D/('pilot-%02d.json'%i)) for i in range(96)])
            audit(evidence)
            with (D/'sample.json').open('x') as f:
                print(json.dumps(evidence,separators=(',',':')),file=f)
        print(json.dumps(audit(evidence),indent=2))
