"""Test independent synthetic keys. A best move alone is not a mate score."""
import sys,json,chess.engine
from pathlib import Path
from common import HERE, digest, load, require
from delay import configure

LEVELS=(256,1024,10000)
KEYS=HERE/'keys.txt'


def puzzles(reserve=False):
    path=HERE/'reserve.txt' if reserve else KEYS
    verified=load(HERE/('reserve.json' if reserve else 'validated.json'))
    require(digest(path)==verified['sha256'])
    if reserve=='queen':
        path=HERE/'queen.txt'
        verified=load(HERE/'queen.json')
    for s,line in zip(path.read_text().splitlines(),verified['lines'],strict=True):
        n,_,fen,move=s.split('|')
        require(int(n)==line['n'] and move==line['key'] and line['answers'])
        yield int(n),chess.Board(fen),move


def probe(path,reserve=False):
    result=[]
    with chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120) as e:
        configure(e)
        for n,b,key in puzzles(reserve):
            rows=[]
            for nodes in LEVELS:
                info=e.analyse(b,chess.engine.Limit(nodes=nodes),game=object())
                rows.append([info['nodes'],info['depth'],info['score'].relative.mate(),
                             ' '.join(m.uci() for m in info['pv'])])
            result.append([n,rows])
    return dict(binary=digest(path),results=result)


def check_searches(v,reserve=False,expected=None):
    expected=expected or load(HERE/'lock.json')['engines'][:2]
    require([r['binary'] for r in v]==expected)
    answers=[[set() for _ in LEVELS] for _ in v]
    proved=[[set() for _ in LEVELS] for _ in v]
    for i,engine in enumerate(v):
        for item,(n,b,key) in zip(engine['results'],puzzles(reserve),strict=True):
            require(item[0]==n)
            for j,(budget,data) in enumerate(zip(LEVELS,item[1],strict=True)):
                used,depth,mate,line=data
                require(0<used<=budget and depth>0 and line)
                copy=b.copy()
                moves=line.split()
                for m in moves:copy.push_uci(m)
                if moves[0]==key:
                    answers[i][j].add(n)
                if mate==2:
                    require(moves[0]==key and len(moves)==3 and copy.is_checkmate())
                    proved[i][j].add(n)
                require(mate!=1)
    def delta(a,b):
        return dict(control=len(a),trial=len(b),gained=sorted(b-a),lost=sorted(a-b))
    return [dict(nodes=amount,move=delta(answers[0][j],answers[1][j]),
                 mate=delta(proved[0][j],proved[1][j])) for j,amount in enumerate(LEVELS)]


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(check_searches(load(HERE/'solutions.json')),indent=2))
    else:
        values=[probe(Path(path)) for path in sys.argv[1:]]
        check_searches(values)
        print(json.dumps(values,separators=(',',':')))
