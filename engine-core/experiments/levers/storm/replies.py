"""Recheck every contact game with a missed search, including hypothetical backups."""
import json
from pathlib import Path
import sys
import chess.engine
import chess.pgn

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from branches_cf import search, check, load, require, digest, configure

LIMIT=240000
BUDGETS=(12000,150000,600000)


def positions():
    m=load(HERE/'matches.json')['storm-external']
    p=HERE/'storm-external.pgn'
    log=p.with_suffix('.jsonl')
    require(digest(log)==m['log_sha256'] and digest(p)==m['pgn_sha256'])
    total=[]
    with p.open() as f:
        for pair in list(map(json.loads,log.read_text().splitlines()))[1:-1]:
            for g in pair['games']:
                game=chess.pgn.read_game(f)
                require(not game.errors and int(game.headers['Round'])==pair['index']+1)
                b=game.board()
                moves=list(game.mainline_moves())
                require([x.uci() for x in moves[16:]]==g['moves'].split())
                for ply,mv in enumerate(moves,1):
                    j=ply-17
                    if j>=0 and j%2==g['white'] and not all(g['search'][j]):
                        n,depth=g['search'][j]
                        event=dict(round=pair['index']+1,ply=ply,nodes=n,depth=depth,
                                   elapsed_ms=g['elapsed_ms'][0][j//2])
                        total.append(event)
                        prior=g['search'][j-2] if j>=2 else None
                        yield b.copy(),dict(**event,played=b.san(mv),fen=b.fen(),prior=prior)
                    b.push(mv)
    require(total==m['candidate_depth_zero'])


def forecast(b,event,line):
    if not event['prior'] or not all(event['prior']):
        require(line is None)
        return None
    n,depth=event['prior']
    root=b.copy()
    reply=root.pop()
    choice=root.pop()
    check(root,line,n)
    tokens=[t.rsplit('...',1)[-1] for t in line['pv'].split() if not t.endswith('.')]
    if line['used']!=n or line['depth']!=depth or depth<3 or len(tokens)<3:
        return None
    if [root.push_san(t) for t in tokens[:2]]!=[choice,reply]:
        return None
    return b.san(b.parse_san(tokens[2]))


def options(item,free,predicted,trials):
    return sorted({item['played'],free['choice'],*(q['choice'] for q in trials),predicted}-{None})


def run(exe,ref):
    require([digest(exe),digest(ref)]==load(HERE/'screen.json')['engines'][1:3])
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=120) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        configure(cf)
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for b,item in positions():
            initial=None
            if item['prior'] and all(item['prior']):
                root=b.copy()
                root.pop()
                root.pop()
                initial=search(cf,root,item['prior'][0])
            alternative=forecast(b,item,initial)
            free=search(sf,b,LIMIT)
            trials=[search(cf,b,n) for n in BUDGETS]
            tests=[search(sf,b,LIMIT,m) for m in options(item,free,alternative,trials)]
            rows.append(dict(item=item,initial=initial,free=free,trials=trials,lines=tests))
    return dict(source=digest(HERE/'matches.json'),engine=digest(exe),reference=digest(ref),rows=rows)


def audit(data):
    require([data['engine'],data['reference']]==load(HERE/'screen.json')['engines'][1:3])
    require(data['source']==digest(HERE/'matches.json'))
    out=[]
    for (b,event),r in zip(positions(),data['rows'],strict=True):
        require(r['item']==event)
        alternative=forecast(b,event,r['initial'])
        check(b,r['free'],LIMIT)
        for v,n in zip(r['trials'],BUDGETS,strict=True):
            check(b,v,n)
            require(v['used']<=n)
        require(options(event,r['free'],alternative,r['trials'])==[v['choice'] for v in r['lines']])
        for v in r['lines']:
            check(b,v,LIMIT)
        out.append(dict(**event,possible=alternative,retries=[v['choice'] for v in r['trials']],
                        reference=r['free']['choice'],scores={v['choice']:v['score'] for v in r['lines']}))
    return out


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        result=audit(load(HERE/'expired.json'))
    else:
        result=run(*map(Path,sys.argv[1:]))
        audit(result)
    print(json.dumps(result,indent=2))
