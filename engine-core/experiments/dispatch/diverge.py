"""Review every first divergence after the external pairs. Keep full reversible history."""
from contextlib import ExitStack
import json
from pathlib import Path
from statistics import median
import sys

import chess.engine
import chess.pgn
from prepare import HERE, digest, require

sys.path.insert(0,str(HERE.parent/'escapes'))
from decisions import configure, search, check, load


def cases():
    pgn=HERE/'dispatch-external.pgn'
    manifest=load(HERE/'matches.json')['dispatch-external']
    require(digest(pgn)==manifest['pgn_sha256'] and manifest['opening_pairs']==12)
    with pgn.open() as f:
        for rnd in range(1,13):
            games=[chess.pgn.read_game(f) for _ in range(2)]
            require(all(g and not g.errors and int(g.headers['Round'])==rnd for g in games))
            games.sort(key=lambda g:g.headers['White'].startswith('Stockfish 19'))
            for i,g in enumerate(games):
                require(g.headers[('White','Black')[i]].startswith('gma-engine-'))
                require(g.headers[('Black','White')[i]].startswith('Stockfish 19'))
            b=chess.Board()
            for a,c in zip(*(g.mainline_moves() for g in games)):
                if a!=c:
                    break
                b.push(a)
            else:
                raise ValueError('No move difference in pair')
            require(b.ply()>=16)
            trial,ref=(a,c) if b.turn else (c,a)
            yield b,dict(round=rnd,ply=b.ply()+1,fen=b.fen(),trial=b.san(trial),reference=b.san(ref))
        require(chess.pgn.read_game(f) is None)


def options(event,probes,free):
    return sorted({event['trial'],event['reference'],free['choice'],
                   *(line['choice'] for group in probes for line in group)})


BUDGETS=(150000,600000)
LIMIT=240000


def run(paths):
    ids=load(HERE/'screen.json')['engines']
    require([digest(p) for p in paths]==ids)
    out=[]
    with ExitStack() as stack:
        base,trial,sf=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(
                str(p.resolve()),timeout=120)) for p in paths]
        configure(base)
        configure(trial)
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for b,event in cases():
            free=search(sf,b,LIMIT)
            probes=[[search(e,b,n) for n in BUDGETS] for e in (base,trial)]
            lines=[search(sf,b,LIMIT,m) for m in options(event,probes,free)]
            out.append(dict(event=event,free=free,probes=probes,lines=lines))
    return dict(engines=ids,source=digest(HERE/'dispatch-external.pgn'),rows=out)


def audit(data):
    require(data['engines']==load(HERE/'screen.json')['engines'])
    require(data['source']==digest(HERE/'dispatch-external.pgn'))
    gaps=[]
    gains=[[],[]]
    result=[]
    for (b,event),row in zip(cases(),data['rows'],strict=True):
        require(row['event']==event)
        free=row['free']
        check(b,free,LIMIT)
        probes=row['probes']
        require(len(probes)==2)
        for pair in probes:
            for line,n in zip(pair,BUDGETS,strict=True):
                check(b,line,n)
                require(0<line['used']<=n)
        require([v['choice'] for v in row['lines']]==options(event,probes,free))
        for line in row['lines']:
            check(b,line,LIMIT)
        scores={v['choice']:v['score'] for v in row['lines']}
        gap=scores[event['reference']]-scores[event['trial']]
        gaps.append(gap)
        for i,(a,c) in enumerate(probes):
            gains[i].append(scores[c['choice']]-scores[a['choice']])
        result.append(dict(round=event['round'],ply=event['ply'],trial=event['trial'],
                   reference=event['reference'],gap=gap,free=free['choice'],
                   default=[p['choice'] for p in probes[0]],buffer=[p['choice'] for p in probes[1]],
                   scores=scores))
    def summary(values):
        return dict(positive=sum(v>0 for v in values),equal=values.count(0),
                    negative=sum(v<0 for v in values),median=median(values))
    return dict(reference_minus_trial=summary(gaps),default_deeper=summary(gains[0]),
                buffer_deeper=summary(gains[1]),rows=result)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        answer=audit(load(HERE/'choices.json'))
    else:
        answer=run(list(map(Path,sys.argv[1:])))
        audit(answer)
    print(json.dumps(answer,indent=2))
