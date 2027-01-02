"""Check each candidate and actual move from full history on the verified reference."""
from pathlib import Path
import json
import sys
import chess.pgn
import chess.engine

HERE=Path(__file__).resolve().parent
EXP=HERE.parent
sys.path.insert(0,str(EXP/'shelter'))
from review import configure, digest, search


def read(p):
    return json.loads(p.read_text())


def matches():
    games=read(HERE/'archive.json')
    paths={row['pgn']:row['digest'] for row in read(HERE/'sources.json')}
    if len(paths)!=26 or games['games']!=368:
        raise ValueError('Wrong archive')
    current={}
    for row in games['testCases']:
        src=row['source']
        if src not in current:
            file=EXP/src
            if digest(file)!=paths[src]:
                raise ValueError('Different game')
            with file.open() as f:
                replay={}
                while g:=chess.pgn.read_game(f):
                    if g.errors:
                        raise ValueError('PGN')
                    side='w' if g.headers['White'].startswith('gma-engine-') else 'b'
                    replay[int(g.headers['Round']),side]=g
                current[src]=replay
        g=current[src][row['round'],row['color']]
        b=g.board()
        for i,m in enumerate(g.mainline_moves(),1):
            if i==row['ply']:
                if row['fen']!=b.fen() or row['move']!=m.uci():
                    raise ValueError('Wrong record')
                yield row,b.copy()
                break
            b.push(m)
        else:
            raise ValueError('Missing position')


def evaluate(reference):
    meta=read(EXP/'shelter/matches.json')['shelter-external']
    if digest(reference)!=meta['hashes'][1]:
        raise ValueError('Reference binary')
    results=[]
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()), timeout=60) as e:
        if configure(e,True)!=meta['reference']:
            raise ValueError('Strength')
        for idx,(row,b) in enumerate(matches()):
            def line(n,m):
                return search(e,b,n,b.san(b.parse_uci(m)))
            options=list(dict.fromkeys([row['move'],*row['options']]))
            attempts={m:line(64000,m) for m in options}
            best=max(row['options'],key=lambda m:attempts[m]['score'])
            gap=attempts[best]['score']-attempts[row['move']]['score']
            detail=None
            if gap>=50 and attempts[best]['score']>=-150:
                left,right=[line(640000,m) for m in [row['move'],best]]
                detail=dict(played=left,lift=right,gap=right['score']-left['score'])
            results.append(dict(index=idx,fen=b.fen(),played=row['move'],best_lift=best,
                                gap=gap,searches=attempts,followup=detail))
    if len(results)!=45:
        raise ValueError('Incomplete')
    return dict(source=digest(HERE/'archive.json'),reference=digest(reference),results=results)


if __name__=='__main__':
    print(json.dumps(evaluate(Path(sys.argv[1])),indent=2))
