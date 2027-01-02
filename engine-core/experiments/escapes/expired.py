"""Reproduce the two zero-node choices and test alternative moves without rewriting results."""
from pathlib import Path
import json
import sys
import subprocess as sp
import chess.engine
import chess.pgn

from decisions import check, configure, search
from keys import digest, load, HERE, require
from contextlib import ExitStack


def cases(folder):
    pgn=folder/'escape-external.pgn'
    log=folder/'escape-external.jsonl'
    header,*pairs,last=[json.loads(r) for r in log.read_text().splitlines()]
    require(last['complete'] and len(pairs)==16)
    require(header['engine_sha256']==load(HERE/'screen.json')['engines'][1:3])
    with pgn.open() as stream:
        for row in pairs:
            for raw in row['games']:
                g=chess.pgn.read_game(stream)
                require(g and not g.errors and int(g.headers['Round'])==row['index']+1)
                moves=list(g.mainline_moves())
                require([m.uci() for m in moves]==(row['opening']+' '+raw['moves']).split())
                b=g.board()
                for ply,m in enumerate(moves):
                    if ply>=16 and raw['search'][ply-16]==[0,0]:
                        require(ply%2==raw['white'] and b.halfmove_clock==0)
                        yield b.copy(),dict(round=row['index']+1,ply=ply+1,fen=b.fen(),
                            legal=b.legal_moves.count(),played=b.san(m),
                            elapsed_ms=raw['elapsed_ms'][0][(ply-16)//2])
                    b.push(m)
        require(chess.pgn.read_game(stream) is None)


def inputs(folder):
    rows=list(cases(folder))
    require([(r['round'],r['ply']) for b,r in rows]==[(209,27),(214,34)])
    return rows


def collect(folder,work,ref):
    meta=load(HERE/'screen.json')
    name=meta['selected']
    trial=work/f'{name}-uci'
    diagnostic=work/'deadline/target/release/expired'
    require(digest(trial)==meta['engines'][1] and digest(ref)==meta['engines'][2])
    require(digest(work/'deadline/src/search.rs')==meta['tests'][name]['search'])
    rows=inputs(folder)
    answers=sp.check_output([diagnostic,*[r['fen'] for b,r in rows]],text=True).splitlines()
    output=[]
    with ExitStack() as stack:
        engine,sf=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=100))
                   for p in (trial,ref)]
        configure(engine)
        require(configure(sf,True)==load(HERE.parent/'lifts/verified.json')['reference'])
        for (b,row),choice in zip(rows,answers,strict=True):
            require(b.parse_uci(choice)==b.parse_san(row['played']))
            trials=[search(engine,b,n) for n in (12000,120000,600000)]
            free=search(sf,b,240000)
            moves=sorted({row['played'],free['choice'],*[r['choice'] for r in trials]})
            checks=[search(sf,b,240000,m) for m in moves]
            output.append(dict(case=row,elapsed_choice=choice,trial=trials,free=free,checks=checks))
    return dict(pgn=digest(folder/'escape-external.pgn'),log=digest(folder/'escape-external.jsonl'),
                tested=meta['engines'][1:3],diagnostic=digest(diagnostic),records=output)


def audit(folder,report):
    require(report['pgn']==digest(folder/'escape-external.pgn'))
    require(report['log']==digest(folder/'escape-external.jsonl'))
    require(report['tested']==load(HERE/'screen.json')['engines'][1:3])
    for (b,item),r in zip(inputs(folder),report['records'],strict=True):
        require(r['case']==item and b.parse_uci(r['elapsed_choice'])==b.parse_san(item['played']))
        check(b,r['free'],240000)
        for line,n in zip(r['trial'],(12000,120000,600000),strict=True):
            check(b,line,n)
            require(0<line['used']<=n)
        expected=sorted({item['played'],r['free']['choice'],*[v['choice'] for v in r['trial']]})
        require(expected==[v['choice'] for v in r['checks']])
        for line in r['checks']:
            check(b,line,240000)
    return report


if __name__=='__main__':
    folder=Path(sys.argv[1])
    data=load(folder/'expired.json') if sys.argv[2]=='--audit' else collect(folder,*map(Path,sys.argv[2:]))
    print(json.dumps(audit(folder,data),indent=2))
