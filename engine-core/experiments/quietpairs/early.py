"""Postgame diagnosis only. Follow all 24 games and retain failed confirmations."""
from pathlib import Path
import json
import sys

import chess.engine
import chess.pgn

from concurrent.futures import ThreadPoolExecutor
from examples import HERE,digest,require,load
from diagnostic import configure,search,check

SHORT=24000
LONG=240000
BUDGETS=(150000,600000,2400000)
SOURCE=HERE/'quietpairs-external.pgn'


def positions():
    require(digest(SOURCE)==load(HERE/'matches.json')['quietpairs-external']['pgn_sha256'])
    with SOURCE.open() as f:
        for game in range(24):
            g=chess.pgn.read_game(f)
            require(g and not g.errors and int(g.headers['Round'])==game//2+25)
            white=g.headers['White'].startswith('gma-engine-')
            b=g.board()
            rows=[]
            for move in g.mainline_moves():
                if b.ply()>=16 and b.turn==white:
                    rows.append((b.copy(),b.san(move)))
                    if len(rows)==10:
                        break
                b.push(move)
            require(1<=len(rows)<=10)
            yield dict(game=game+1,round=game//2+25,color='white' if white else 'black'),rows
        require(chess.pgn.read_game(f) is None)


def gap(lines):
    return lines[0]['score']-lines[1]['score']


def target(probes):
    return max(range(len(probes)),key=lambda i:gap(probes[i]))


def moves(original,free,quick,deep):
    return sorted({original,free['choice'],quick[0]['choice'],*(d['choice'] for d in deep)})


def part(engine,ref,part_cases):
    ids=load(HERE/'screen.json')['engines'][1:3]
    require([digest(engine),digest(ref)]==ids)
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=120) as trial, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as sf:
        configure(trial)
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for game,positions_in_game in part_cases:
            scans=[]
            for b,original in positions_in_game:
                best=search(sf,b,SHORT)
                forced=search(sf,b,SHORT,original) if best['choice']!=original else best
                scans.append([best,forced])
            i=target(scans)
            b,original=positions_in_game[i]
            free=search(sf,b,LONG)
            deep=[search(trial,b,n) for n in BUDGETS]
            choices=moves(original,free,scans[i],deep)
            scores=[search(sf,b,LONG,m) for m in choices]
            rows.append(dict(game=game,scans=scans,free=free,deep=deep,scores=scores))
            print('finished game',game['game'],file=sys.stderr,flush=True)
    return rows


def play(engine,ref):
    inputs=list(positions())
    def run(i):
        return part(engine,ref,inputs[i::3])
    with ThreadPoolExecutor(max_workers=3) as pool:
        records=[r for block in pool.map(run,range(3)) for r in block]
    ids=[digest(engine),digest(ref)]
    return dict(engines=ids,pgn=digest(SOURCE),rows=sorted(records,key=lambda r:r['game']['game']))


def audit(data):
    require(data['engines']==load(HERE/'screen.json')['engines'][1:3] and data['pgn']==digest(SOURCE))
    table=[]
    for (g,seq),row in zip(positions(),data['rows'],strict=True):
        require(row['game']==g)
        for (board,played),scan in zip(seq,row['scans'],strict=True):
            require(len(scan)==2 and scan[1]['choice']==played)
            for v in scan:
                check(board,v,SHORT)
            if scan[0]['choice']==played:
                require(scan[0]==scan[1])
        i=target(row['scans'])
        b,original=seq[i]
        check(b,row['free'],LONG)
        for line,n in zip(row['deep'],BUDGETS,strict=True):
            check(b,line,n)
            require(line['used']<=n)
        for line in row['scores']:
            check(b,line,LONG)
        scores={v['choice']:v['score'] for v in row['scores']}
        require(list(scores)==moves(original,row['free'],row['scans'][i],row['deep']))
        ref=row['free']['choice']
        deep=[v['choice'] for v in row['deep']]
        table.append(dict(**g,ply=b.ply()+1,fen=b.fen(),played=original,screen_gap=gap(row['scans'][i]),
                          reference=ref,confirmed_gap=scores[ref]-scores[original],
                          deep=deep,deltas=[scores[m]-scores[original] for m in deep],scores=scores))
    return dict(positions=sum(len(v['scans']) for v in data['rows']),selected=len(table),
                confirmed_100=sum(t['confirmed_gap']>=100 for t in table),
                scores_with_mate_encoding=sum(any(abs(v)>=4000 for v in r['scores'].values()) for r in table),
                budgets=[dict(nodes=n,reference_choice=sum(t['deep'][i]==t['reference'] for t in table),
                              better=sum(t['deltas'][i]>0 for t in table),
                              worse=sum(t['deltas'][i]<0 for t in table),
                              same=sum(t['deltas'][i]==0 for t in table),
                              still_short_100=sum(t['confirmed_gap']-t['deltas'][i]>=100 for t in table))
                         for i,n in enumerate(BUDGETS)],rows=table)


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        output=audit(load(HERE/'early.json'))
    else:
        output=play(*map(Path,sys.argv[1:]))
        audit(output)
    print(json.dumps(output,separators=(',',':')) if 'pgn' in output else json.dumps(output,indent=2))
