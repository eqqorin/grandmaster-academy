"""Compare decision stability as the search budget rises, keeping full game history."""
from pathlib import Path
import sys
import json
import chess.engine
import chess.pgn
from verify import hashes, digest, require, here
from review import configure, analyze

binary,sf=map(Path,sys.argv[1:])
require(digest(binary)==hashes['evasions'] and digest(sf)==hashes['reference'])
records=json.loads((here/'diagnosis.json').read_text())
evidence=json.loads((here/'verified.json').read_text())
factors=[1,1.5,2,3,4,6,10]
summary={str(f):[] for f in factors}

with (here/'evasions-external.pgn').open() as pgn, chess.engine.SimpleEngine.popen_uci(str(binary.resolve())) as engine, chess.engine.SimpleEngine.popen_uci(str(sf.resolve())) as teacher:
    require(configure(teacher,True)==evidence['reference'])
    for case in records:
        game=chess.pgn.read_game(pgn)
        b=game.board()
        for m in game.mainline_moves():
            if b.ply()+1==case['selected']['ply']:
                break
            b.push(m)
        require(not game.errors and b.fen()==case['fen'])
        forced=case['forced']
        for factor in factors:
            n=int(case['budget']*factor)
            r=analyze(engine,b,n)
            require(0<r['nodes']<=n)
            if r['san'] not in forced:
                forced[r['san']]=analyze(teacher,b,600000,b.parse_san(r['san']))
            score=forced[r['san']]['score']
            loss=forced[case['free']['san']]['score']-score
            if factor in (1,10):
                expected=case['retry']['replay' if factor==1 else 'longer']
                require(r['san']==expected['san'] and loss==expected['gap'])
            summary[str(factor)].append(dict(round=case['round'],side=case['side'],move=r['san'],depth=r['depth'],
                                             nodes=r['nodes'],estimate=score,gap=loss))
    require(len(records)==16 and not chess.pgn.read_game(pgn))
print(json.dumps(summary,indent=2))
