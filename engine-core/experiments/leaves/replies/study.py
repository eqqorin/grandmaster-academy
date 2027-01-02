"""Collect the final moves and root bounds, then independently verify every treatment."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
import sys
import json
import chess.engine

ROOT = Path('engine-core/experiments/leaves').resolve()
sys.path.insert(0, str(ROOT))
from inputs import digest, load, require
from delay import configure, search, check
from deeper import cases, verify
from splits import BUDGETS
from extra import audit as verify_extra

HERE = Path(__file__).resolve().parent
BIN = HERE/'trial/target/release/uci'
MODES = ('base', 'lmr', 'pruning', 'both')
LIMIT = 2400000


def sample():
    deeper = load(ROOT/'deeper.json')
    verify(deeper)
    expected = deeper['rows'][::2]
    for (board, row), data in zip(cases(), expected, strict=True):
        require(row['offset'] == data['offset'])
        yield board, row, data['lines'][-1]


def run(job):
    mode, (board, row, orig) = job
    dest = HERE / f"{row['offset']}-{mode}.txt"
    board = board.copy()
    with dest.open('x') as stream, chess.engine.SimpleEngine.popen_uci(
            str(BIN), stderr=stream, env=dict(os.environ,CROWN_REPLIES=mode,CROWN_TRACE='1'), timeout=180) as cf:
        configure(cf)
        actual = search(cf, board, LIMIT)
        check(board, actual, LIMIT)
    require(actual['used'] == LIMIT and (mode != 'base' or actual == orig))
    spec = {board.parse_san(x).uci() for x in (row['trial'],row['parent'],actual['choice'],orig['choice'])}
    keep = []
    for line in dest.read_text().splitlines():
        depth, rank, mv, *data = line.split()
        board.parse_uci(mv)
        require(len(data)==7)
        if mv in spec:
            keep.append([int(depth),int(rank),mv,*map(int,data)])
    require(keep and any(r[0]==actual['depth'] and r[2]==board.parse_san(actual['choice']).uci()
                         and r[-1]==actual['score'] and r[4]<r[-1]<r[5] for r in keep))
    return dict(mode=mode,offset=row['offset'],result=actual,trace=digest(dest),rows=keep)


def collect():
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(run, [(m, pos) for pos in sample() for m in MODES]))
    print(json.dumps(dict(sha=digest(BIN),plan=digest(HERE/'PLAN.md'),
                          prepare=digest(HERE/'prepare.py'),data=rows)))


def scored():
    scores = {}
    for item in load(ROOT/'splits.json')['rows']:
        key = item['position']['offset']
        scores[key]={}
        for lines in item['forced']:
            for l in lines:
                scores[key].setdefault(l['choice'], []).append(l)
    extra = load(ROOT/'extra.json')
    verify_extra(extra)
    for item in extra['rows']:
        scores[item['offset']][item['move']] = item['lines']
    return scores


def unseen():
    traces=load(HERE/'traces.json')
    scores=scored()
    entries=iter(traces['data'])
    for b,item,orig in sample():
        i=item['offset']
        remaining=set()
        for m in MODES:
            entry=next(entries)
            require(entry['offset']==i and entry['mode']==m)
            line=entry['result']
            check(b,line,LIMIT)
            require(m!='base' or line==orig)
            if line['choice'] not in scores[i]:
                remaining.add(line['choice'])
        for move in sorted(remaining):
            yield b,i,move
    require(next(entries,None) is None)


def additions(ref):
    require(digest(ref)==load(ROOT/'verified.json')['sha256'])
    def probe(job):
        b,i,m=job
        with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=180) as sf:
            require(configure(sf,True)==load(ROOT/'verified.json')['reference'])
            return dict(offset=i,move=m,lines=[search(sf,b,n,m) for n in BUDGETS])
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(probe,unseen()))
    print(json.dumps(dict(reference=digest(ref),traces=digest(HERE/'traces.json'),data=rows),indent=2))


def audit():
    scored_moves=scored()
    proof=load(HERE/'more.json')
    require(proof['reference']==load(ROOT/'verified.json')['sha256'])
    require(proof['traces']==digest(HERE/'traces.json'))
    for (b,i,m),row in zip(unseen(),proof['data'],strict=True):
        require(row['offset']==i and row['move']==m)
        for n,line in zip(BUDGETS,row['lines'],strict=True):
            check(b,line,n)
            require(line['choice']==m)
        scored_moves[i][m]=row['lines']
    summary={}
    for entry in load(HERE/'traces.json')['data']:
        i=entry['offset']
        line=entry['result']
        choice=line['choice']
        summary.setdefault(i,{})[entry['mode']]=[choice,line['depth'],*[v['score'] for v in scored_moves[i][choice]]]
    print(json.dumps(summary,indent=2))


if __name__=='__main__':
    if sys.argv[1]=='trace':
        collect()
    elif sys.argv[1]=='audit':
        audit()
    else:
        additions(Path(sys.argv[1]))
