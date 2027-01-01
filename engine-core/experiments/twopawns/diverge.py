"""Evaluate the first move where the two sides diverged, one per validation pair."""
from contextlib import ExitStack
from pathlib import Path
import json, sys
import chess.engine
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze,configure,digest
from audit import require
hashes=json.loads((here/'builds.json').read_text())


def choose(row):
    games=sorted(row['games'],key=lambda g:g['white'])
    require([g['white'] for g in games]==[0,1])
    b=chess.Board()
    for m in row['opening'].split():
        b.push_uci(m)
    for i,(a,c) in enumerate(zip(*(g['moves'].split() for g in games))):
        if a!=c:
            require(all(g['search'][i][0]==12000 for g in games))
            return b,[b.parse_uci(m) for m in ([a,c] if b.turn else [c,a])]
        b.push_uci(a)
    require(games[0]['moves']==games[1]['moves'])
    return b,None


def score(sf,b,moves,limit):
    forced=[analyze(sf,b,limit,m) for m in moves]
    return dict(choice=[r['san'] for r in forced],cp=[r['score'] for r in forced],
                delta=forced[0]['score']-forced[1]['score'],lines=[r['line'] for r in forced])


def study(engines,path):
    sf=engines[2]
    header,*pairs,summary=map(json.loads,path.read_text().splitlines())
    require(summary.get('complete') and len(pairs)==96 and header['book_sha256']==digest(here/'validation.pgn'))
    require(header['engine_sha256']==[hashes['castle'],hashes['previous']])
    cases=[]
    equal=[]
    for row in pairs:
        b,moves=choose(row)
        n=row['index']+1
        if not moves:
            equal.append(n)
            continue
        for cf,mv in zip(engines[:2],moves,strict=True):
            require(analyze(cf,b,12000)['move']==mv.uci())
        cases.append(dict(round=n,ply=b.ply()+1,fen=b.fen(),**score(sf,b,moves,120000)))
    ranked=sorted(cases,key=lambda x:x['delta'])
    for case in ranked[:6]+ranked[-6:]:
        b,moves=choose(pairs[case['round']-1])
        require(b.fen()==case['fen'])
        retry=[analyze(cf,b,48000) for cf in engines[:2]]
        case['deeper']=score(sf,b,moves,800000)
        case['retry']=[r['san'] for r in retry]
    return dict(identical=equal,first_differences=cases)


if __name__=='__main__':
    with ExitStack() as stack:
        engines=[]
        for name,binary in zip(['castle','previous','reference'],map(Path,sys.argv[1:4]),strict=True):
            require(hashes[name]==digest(binary))
            engines.append(stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(binary.resolve()),timeout=120)))
        require(configure(engines[-1],True)==json.loads((here.parent/'evasions/verified.json').read_text())['reference'])
        print(json.dumps(study(engines,here/'castle-validation.jsonl'),indent=2))
