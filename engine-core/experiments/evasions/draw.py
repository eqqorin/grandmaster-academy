"""Test if a pin penalty mattered on the recorded line in game 210 as White."""
from contextlib import ExitStack
from pathlib import Path
import sys
import json
import chess.engine
from verify import require, hashes, digest, here, record
from review import analyze, configure

def compare(path,engines):
    start,pair=map(json.loads,path.read_text().splitlines()[:2])
    require(start['engine_sha256']==[hashes['pins'],hashes['reference']])
    sf=engines['reference']
    require(configure(sf,True)==pair['reference'])
    g=next(g for g in pair['games'] if not g['white'])
    require(g['score']==0.5 and pair['index']==209)
    b=chess.Board()
    for m in pair['opening'].split():
        b.push_uci(m)
    decisions=[]
    for (n,d),move in zip(g['search'],g['moves'].split(),strict=True):
        if b.turn==chess.WHITE and len(decisions)<32:
            choices={key:analyze(engines[key],b,n) for key in ('pins','firstpass','evasions')}
            require(choices['pins']['move']==move and n>0 and d>0)
            moves={c['move'] for c in choices.values()}
            scores={}
            if len(moves)>1:
                for uc in sorted(moves):
                    mv=b.parse_uci(uc)
                    scores[b.san(mv)]=analyze(sf,b,200000,mv)['score']
            decisions.append(dict(ply=b.ply()+1,nodes=n,choices={k:c['san'] for k,c in choices.items()},scores=scores))
        b.push_uci(move)
    require(len(decisions)==32 and b.is_fifty_moves() and not b.is_checkmate())
    return dict(final=b.fen(),plies=b.ply(),decisions=decisions)


if __name__=='__main__':
    with ExitStack() as stack:
        engines={}
        for key,path in zip(['pins','firstpass','evasions','reference'],map(Path,sys.argv[1:5]),strict=True):
            require(digest(path)==hashes[key])
            engines[key]=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120))
        result=compare(Path(sys.argv[5]) if len(sys.argv)>5 else here/'pins-external.jsonl',engines)
        record(here/'draw.json',result)
        for row in result['decisions']:
            if row['scores']:
                print(row)
