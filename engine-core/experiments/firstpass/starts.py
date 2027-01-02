"""Measure how the first decisions respond to additional search, with fresh searches throughout."""
from pathlib import Path
from statistics import median
import sys
import json
import chess.pgn
import chess.engine

from delay import HERE, digest, load, require, check, search, configure

BUDGETS=(12000,150000,600000)
REF=300000
TAG='firstpass-external'


def starts():
    path=HERE/(TAG+'.pgn')
    log=path.with_suffix('.jsonl')
    meta=load(HERE/'matches.json')[TAG]
    require([digest(path),digest(log)]==[meta['pgn_sha256'],meta['log_sha256']])
    pairs=[json.loads(line) for line in log.read_text().splitlines()][1:-1]
    require([p['index'] for p in pairs]==list(range(12,24)))
    with path.open() as f:
        for pair in pairs:
            require(sorted(g['white'] for g in pair['games'])==[0,1])
            for g in pair['games']:
                game=chess.pgn.read_game(f)
                require(game and not game.errors and int(game.headers['Round'])==pair['index']+1)
                b=game.board()
                seq=list(game.mainline_moves())
                require([m.uci() for m in seq]==pair['opening'].split()+g['moves'].split())
                first=16+g['white']
                for i,move in enumerate(seq[:first+3]):
                    if i==first or i==first+2:
                        item=dict(rd=pair['index']+1,ply=i+1,played=b.san(move),fen=b.fen(),
                                  game_search=g['search'][i-16])
                        yield b.copy(),item
                    b.push(move)
        require(chess.pgn.read_game(f) is None)


def options(item,free,lines):
    return sorted({item['played'],free['choice'],*(d['choice'] for d in lines)})


def run(exe,ref):
    require([digest(exe),digest(ref)]==load(HERE/'screen.json')['engines'][1:3])
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=180) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=180) as sf:
        configure(cf)
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for b,item in starts():
            lines=[search(cf,b,n) for n in BUDGETS]
            free=search(sf,b,REF)
            forced=[search(sf,b,REF,m) for m in options(item,free,lines)]
            yield dict(item=item,lines=lines,free=free,forced=forced)


def audit(report):
    scores=[]
    for (b,item),r in zip(starts(),report,strict=True):
        require(r['item']==item)
        for line,n in zip(r['lines'],BUDGETS,strict=True):
            check(b,line,n)
            require(line['used']<=n)
        free=r['free']
        check(b,free,REF)
        values={}
        for s,m in zip(r['forced'],options(item,free,r['lines']),strict=True):
            check(b,s,REF)
            require(s['choice']==m)
            values[m]=s['score']
        choices=[item['played']]+[line['choice'] for line in r['lines']]
        gaps=[values[free['choice']]-values[m] for m in choices]
        scores.append(dict(round=item['rd'],ply=item['ply'],reference=free['choice'],choices=choices,gaps=gaps))
    require(len(scores)==48)
    def stats(k):
        diff=[r['gaps'][k] for r in scores]
        return dict(match=sum(r['reference']==r['choices'][k] for r in scores),
                    median=median(diff),sum_gap=sum(diff),at_least_75=sum(x>=75 for x in diff),
                    negative=sum(x<0 for x in diff),max=max(diff))
    return dict(games=digest(HERE/(TAG+'.pgn')), engines=load(HERE/'screen.json')['engines'][1:3],
                budgets=['played',*BUDGETS],stats=[stats(i) for i in range(4)],
                persistent=[r for r in scores if min(r['gaps'][0],r['gaps'][-1])>=75],
                recovered=[r for r in scores if r['gaps'][0]>=75 and r['gaps'][-1]<=25])


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'starts.json')),indent=2))
    else:
        evidence=[]
        for r in run(*map(Path,sys.argv[1:])):
            evidence.append(r)
            print(len(evidence),file=sys.stderr,flush=True)
        audit(evidence)
        print(json.dumps(evidence,separators=(',',':')))
