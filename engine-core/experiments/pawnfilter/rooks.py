"""Locate the first inferior reply along an apparent drawing or winning line."""
from pathlib import Path
import json
import sys
import chess.syzygy
from promotion import diagram
from build import HERE,digest,load,require
from speed import Engine,check

LIMITS=(2400000,8000000)


def targets():
    source=load(HERE/'deeper.json')
    return [r for r in source['cases'] if r['wdl'][-1]!=r['score']]


def trace(tb,board,line):
    b=board.copy()
    check(b,line)
    moves=[]
    for token in line[-1].split():
        before=tb.probe_wdl(b)
        m=b.parse_uci(token)
        fen=b.fen()
        san=b.san(m)
        legal=b.legal_moves.count()
        b.push(m)
        try:
            value=-tb.probe_wdl(b)
        except KeyError:
            require(m.promotion is not None)
            return dict(reason='promotion outside available tables',moves=moves)
        require(value<=before)
        moves.append([san,before,value])
        if len(moves)>1 and value<before:
            parent=chess.Board(fen)
            best=[]
            unknown=[]
            for candidate in list(parent.legal_moves):
                child=parent.copy()
                child.push(candidate)
                try:
                    if -tb.probe_wdl(child)==before:
                        best.append(parent.san(candidate))
                except KeyError:
                    require(candidate.promotion is not None)
                    unknown.append(parent.san(candidate))
            require(best or unknown)
            return dict(reason='first later change of result',moves=moves,fen=fen,
                        legal=legal,verified_best=best,unavailable=unknown)
    return dict(reason='end of variation',moves=moves)


def study(tables,path=None):
    selection=targets()
    data=load(HERE/'deeper.json')
    records=[]
    if path:
        require(data['engine']==digest(path))
        with Engine(path) as e:
            for r in selection:
                b=diagram(bytes.fromhex(r['key']))[0]
                lines=[]
                for n in LIMITS:
                    e.reset()
                    lines.append(e.go(b,f'nodes {n}')[0])
                records.append(lines)
    else:
        records=[r['lines'][1:] for r in load(HERE/'rooks.json')['cases']]
    cases=[]
    with chess.syzygy.open_tablebase(str(tables)) as tb:
        for r,raw in zip(selection,records,strict=True):
            b,best,score=diagram(bytes.fromhex(r['key']))
            lines=[r['retry'][-1],*raw]
            for n,line in zip((600000,*LIMITS),lines,strict=True):
                require(0<line[0]<=n and line[1]>0)
            traces=[trace(tb,b,line) for line in lines]
            require(traces[0]['moves'][0][-1]==r['wdl'][-1])
            cases.append(dict(key=r['key'],fen=b.fen(),best=b.san(best),wdl=score,
                              lines=lines,traces=traces))
    return dict(source=digest(HERE/'deeper.json'),budgets=[600000,*LIMITS],cases=cases)


if __name__=='__main__':
    if sys.argv[2]=='--audit':
        require(study(Path(sys.argv[1]))==load(HERE/'rooks.json'))
    else:
        print(json.dumps(study(*map(Path,sys.argv[1:])),indent=2))
