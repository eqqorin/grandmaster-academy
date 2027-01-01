"""Measure conversion of forced endings on the attacking side in old engine games."""
from common import HERE,load,digest,require
from holdout import finish
from solutions import configure
from collections import Counter
from pathlib import Path
from contextlib import ExitStack
import sys,json,chess.engine,chess.pgn

SOURCE=HERE.parent/'pressure/all-external.json'
LIMITS=(1024,10000)


def drawn(b):
    return b.is_fifty_moves() or b.is_repetition(3)


def forces(b,move):
    b.push(move)
    try:
        if drawn(b):return False
        any_reply=False
        for reply in list(b.legal_moves):
            any_reply=True
            b.push(reply)
            works=not drawn(b) and finish(b) is not None
            b.pop()
            if not works:return False
        return any_reply
    finally:
        b.pop()


def sample(exclusions):
    sources={digest(p):p for p in HERE.parent.rglob('*.pgn')}
    for j,r in enumerate(load(SOURCE)['reports']):
        p=sources[r['pgn_sha256']]
        require(p.name==r['pgn'])
        with p.open() as f:
            for i in range(2*r['pairs']):
                game=chess.pgn.read_game(f)
                require(game and not game.errors)
                b=game.end().board()
                if not b.is_checkmate():
                    exclusions['not_checkmate']+=1
                    continue
                b.pop()
                b.pop()
                move=b.pop()
                if drawn(b):
                    exclusions['claim']+=1
                elif finish(b) is not None:
                    exclusions['faster']+=1
                elif not forces(b,move):
                    exclusions['avoidable']+=1
                else:
                    yield [j,i],b
            require(chess.pgn.read_game(f) is None)


def solve(e,b,limit):
    a=e.analyse(b,chess.engine.Limit(nodes=limit),game=object())
    return [a['nodes'],a['depth'],a['score'].relative.mate(),' '.join(m.uci() for m in a.get('pv',[]))]


def score(b,a,n):
    nodes,depth,mate,pv=a
    require(0<=nodes<=n and depth>=0)
    if not nodes or not depth or not pv:return False
    copy=b.copy()
    for m in pv.split():copy.push_uci(m)
    if mate!=2:return False
    return len(pv.split())==3 and copy.is_checkmate() and forces(b,b.parse_uci(pv.split()[0]))


def study(files=None,raw=None):
    builds=[load(HERE/'lock.json')['engines'][0],load(HERE/'boundary.json')['build'],load(HERE/'searches.json')['guard']]
    exclusions=Counter()
    records=[]
    hits=[[set() for _ in builds] for _ in LIMITS]
    incomplete=[]
    unconfirmed=[]
    sparse=set()
    with ExitStack() as stack:
        if files:
            require([digest(x) for x in files]==builds)
            engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(x.resolve()),timeout=120)) for x in files]
            for e in engines:configure(e)
        else:
            rows=iter(raw['records'])
        for i,(pair,b) in enumerate(sample(exclusions)):
            if len(b.piece_map())<=12:sparse.add(i)
            if files:
                responses=[[solve(e,b,n) for e in engines] for n in LIMITS]
            else:
                saved,responses=next(rows)
                require(pair==saved)
            for k,(n,group) in enumerate(zip(LIMITS,responses,strict=True)):
                require(len(group)==len(builds))
                for j,a in enumerate(group):
                    if not a[0] or not a[1] or not a[3]:incomplete.append([i,n,j,a])
                    if score(b,a,n):hits[k][j].add(i)
                    elif a[2]==2:unconfirmed.append([i,n,j,a])
            records.append([pair,responses])
    size=len(records)
    require(size+sum(exclusions.values())==800)
    data=dict(plan=digest(HERE/'TRANSFER.md'),source=digest(SOURCE),builds=builds,records=records)
    if not files:require(data==raw)
    def stats(group):
        return [dict(limit=n,control=len(a&group),horizon=len(b&group),guard=len(c&group),
                     gained=sorted((b-a)&group),lost=sorted((a-b)&group),guard_gained=sorted((c-a)&group),
                     guard_lost=sorted((a-c)&group)) for n,(a,b,c) in zip(LIMITS,hits,strict=True)]
    all_cases=set(range(size))
    return data,dict(incomplete=incomplete,unconfirmed=unconfirmed,excluded=exclusions,eligible=size,sparse=len(sparse),all=stats(all_cases),
                     twelve_or_less=stats(sparse),more_than_twelve=stats(all_cases-sparse))


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(study(raw=load(HERE/'endings.json'))[1],indent=2))
    else:
        data,stats=study(files=list(map(Path,sys.argv[1:])))
        print(json.dumps(data,separators=(',',':')))
        print(stats['eligible'],stats['excluded'],file=sys.stderr)
