"""Paired, fixed-node root move probes on a previously used synthetic opening set."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json
import sys
import chess.pgn
import chess.engine

D=Path(__file__).resolve().parent
EXP=Path('engine-core/experiments').resolve()
sys.path.insert(0,str(EXP/'leaves'))
from inputs import digest,load,require
from delay import configure, search, check

BOOK=EXP/'rookrace/development.pgn'
N=150000
BUDGETS=(200000,600000)
IDENTITY=load(EXP/'leaves/verified.json')


def boards():
    require(digest(BOOK)==load(EXP/'leaves/screen.json')['book'])
    seen=set()
    with BOOK.open() as f:
        for i in range(96):
            g=chess.pgn.read_game(f)
            require(g and not g.errors)
            board=g.end().board()
            require(board.ply()==16 and board.is_valid() and not board.is_game_over())
            require(board.fen() not in seen)
            seen.add(board.fen())
            yield i, board


def anchors(parent,ref):
    t=D/'trial'
    checklog=(D/'build.log').read_text().splitlines()
    tests=sorted(l[5:-7] for l in checklog if l.startswith('test ') and l.endswith(' ... ok'))
    require(len(tests)==77 and not any('FAILED' in l or l.startswith(('error','warning:')) for l in checklog))
    require(any('Finished ' in l and 'dev' in l for l in checklog))
    require(digest(parent)==load(EXP/'leaves/screen.json')['engines'][3])
    require(digest(ref)==IDENTITY['sha256'])
    return dict(book=digest(BOOK), native=digest(t/'target/release/uci'), parent=digest(parent),
                ref=digest(ref), tests=tests, source=digest(t/'src/search.rs'),
                files={name:digest(D/name) for name in ['PLAN.md','build.py','cost.rs','study.py']})


def play(paths):
    def one(job):
        ix,start = job
        with chess.engine.SimpleEngine.popen_uci(str(paths[ix].resolve()), timeout=180) as uci:
            configure(uci)
            lines=[]
            for j,b in boards():
                if j%2!=start:
                    continue
                line=search(uci,b,N)
                check(b,line,N)
                require(line['used']==N)
                lines.append((j,ix,line))
            return lines
    with ThreadPoolExecutor(max_workers=4) as pool:
        data=sorted(row for group in pool.map(one, [(i,t) for i in range(2) for t in range(2)]) for row in group)
    return [[i,data[2*i][2],data[2*i+1][2]] for i in range(96)]


def different():
    data=load(D/'moves.json')
    for (i,b),(ix,trial,old) in zip(boards(),data,strict=True):
        require(i==ix)
        check(b,trial,N)
        check(b,old,N)
        if trial['choice']!=old['choice']:
            yield i,b,[trial['choice'],old['choice']]


def score(ref):
    items=list(different())
    def chunk(part):
        rows=[]
        with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as sf:
            require(configure(sf,True)==IDENTITY['reference'])
            for j,(i,board,moves) in enumerate(items):
                if j%4!=part:
                    continue
                lines=[[search(sf,board,n,m) for m in moves] for n in BUDGETS]
                rows.append([i,lines])
        return rows
    with ThreadPoolExecutor(max_workers=4) as pool:
        return sorted(row for group in pool.map(chunk,range(4)) for row in group)


def audit():
    pin=load(D/'lock.json')
    for k,v in pin['files'].items():
        require(digest(D/k)==v)
    require(pin['ref']==IDENTITY['sha256'] and pin['book']==digest(BOOK))
    diffs=[[],[]]
    for (i,b,moves),(ix,lines) in zip(different(),load(D/'scores.json'),strict=True):
        require(i==ix)
        for j,(n,pair) in enumerate(zip(BUDGETS,lines,strict=True)):
            for m,line in zip(moves,pair,strict=True):
                check(b,line,n)
                require(line['choice']==m)
            diffs[j].append(pair[0]['score']-pair[1]['score'])
    summaries=[dict(nodes=n,mean_cp=sum(d)/96,positive=sum(x>0 for x in d),
                    negative=sum(x<0 for x in d),tied=d.count(0)) for n,d in zip(BUDGETS,diffs)]
    depth=[sum(r[k]['depth'] for r in load(D/'moves.json'))/96 for k in (1,2)]
    return dict(pin=digest(D/'lock.json'),moves=digest(D/'moves.json'),scores=digest(D/'scores.json'),
                openings=96,changed=len(diffs[0]),depth_trial_control=depth,results=summaries,
                advance=all(sum(d)>0 for d in diffs) and summaries[1]['positive']>=summaries[1]['negative'])


def save(file,data):
    with (D/file).open('x') as f:
        print(json.dumps(data,indent=2),file=f)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(),indent=2))
    else:
        parent,ref=map(Path,sys.argv[1:])
        pin=anchors(parent,ref)
        if not (D/'lock.json').exists():
            save('lock.json',pin)
        require(load(D/'lock.json')==pin)
        if not (D/'moves.json').exists():
            save('moves.json',play([D/'trial/target/release/uci',parent]))
        print('different',len(list(different())),flush=True)
        if not (D/'scores.json').exists():
            save('scores.json',score(ref))
        print(json.dumps(audit(),indent=2))
