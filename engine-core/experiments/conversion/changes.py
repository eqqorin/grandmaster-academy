"""Recheck every changed tactical answer with a deeper budget and a forced comparison."""
from contextlib import ExitStack
import sys,json
from pathlib import Path
import chess.engine
from verify import here,require,hashes,digest
from review import configure,analyze


def examine(control,trial,sf):
    problems=json.loads((here.parents[2]/'assets/problems.json').read_text())
    positions={p[1]:p for p in problems if p[4]!='mateIn1'}
    by_id={p[0]:p for p in positions.values()}
    require(len(positions)==len(by_id)==1279)
    changes=json.loads((here/'tactics.json').read_text())['pressure']
    for mode in ['gained','lost']:
        for key in changes[mode]:
            _,fen,line,*rest=by_id[key]
            b=chess.Board(fen)
            original=[analyze(e,b,10000) for e in (control,trial)]
            require([m['move']==line[0] for m in original]==[mode=='lost',mode=='gained'])
            deeper=[analyze(e,b,80000) for e in (control,trial)]
            forced=[analyze(sf,b,200000,b.parse_uci(m['move'])) for m in original]
            yield dict(key=key,change=mode,fen=fen,target=line[0],original=original,retry=deeper,forced=forced,
                       gain=forced[1]['score']-forced[0]['score'])


if __name__=='__main__':
    paths=list(map(Path,sys.argv[1:]))
    require(list(map(digest,paths))==[hashes[t] for t in ['previous','pressure','reference']])
    with ExitStack() as group:
        engines=[group.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120)) for p in paths]
        require(configure(engines[-1],True)==json.loads((here.parent/'twopawns/verified.json').read_text())['reference'])
        print(json.dumps(list(examine(*engines)),indent=2))
