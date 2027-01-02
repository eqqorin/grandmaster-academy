"""Combine the two replays and count actual defensive choices on the played boards."""
import json
from pathlib import Path
import chess
import chess.pgn

from decisions import saving
from schedule import HERE, LIFTS, PLAN, SCHEDULE, load, digest, require, BOOK
from revalue import audit


def count_escapes(name,expected,proof):
    log=HERE/(name+'.jsonl')
    pgn=HERE/(name+'.pgn')
    require(digest(log)==expected['log_sha256'] and
            digest(pgn)==proof['pgn']==expected['pgn_sha256'])
    require(proof['totals']==[expected[k] for k in ('losses','draws','wins')])
    rows=list(map(json.loads,log.read_text().splitlines()))[1:-1]
    require(2*len(rows)==proof['games'])
    turns=[0,0]
    available=[0,0]
    rescued=[0,0]
    multiple=[0,0]
    plies=0
    identical=0
    with pgn.open() as f:
        for pair in rows:
            one,two=pair['games']
            require(one['white']!=two['white'])
            identical+=one['moves']==two['moves']
            for record in (one,two):
                g=chess.pgn.read_game(f)
                require(g and not g.errors and int(g.headers['Round'])==pair['index']+1)
                b=g.board()
                moves=list(g.mainline_moves())
                require([m.uci() for m in moves]==(pair['opening']+' '+record['moves']).split())
                for i,m in enumerate(moves):
                    if i>=16:
                        idx=(i%2)^record['white']
                        turns[idx]+=1
                        risk,options=saving(b)
                        multiple[idx]+=len(risk)>=2
                        available[idx]+=bool(options)
                        rescued[idx]+=m.uci() in options
                    b.push(m)
                    plies+=1
                require(b.result(claim_draw=True)==g.headers['Result']!='*')
        require(chess.pgn.read_game(f) is None)
    require(plies==proof['plies'] and turns==expected['turns'])
    return dict(plies=plies,turns=turns,available=available,played=rescued,
                multiple=multiple,identical_pairs=identical)


def report():
    current=load(HERE/'series.json')
    prior=LIFTS/'series.json'
    matches=load(HERE/'matches.json')
    replay=load(HERE/'replay.json')
    proof=load(HERE/'verified.json')
    inputs=load(HERE/'screen.json')
    engines=inputs['engines']
    require(current['plan']==PLAN==digest(HERE/'MATCH.md'))
    require(current['prior']==digest(prior) and current['current']==digest(HERE/'matches.json'))
    require(proof['reference']==matches['escape-external']['reference']==current['reference'])
    require(proof['sha256']==engines[2])
    require(proof['wins']==len(replay['escape-external']['referenceWinsByCrownforge']))
    for k in ('games','wins','draws','losses'):
        require(current['archive'][k]==load(prior)['archive'][k]+proof[k])
        require(current['archive'][k]==sum(d[k] for d in current['builds'].values()))
    require(set(matches)==set(replay)=={r[0] for r in SCHEDULE})
    results={}
    for name,start,n,opp in SCHEDULE:
        record=matches[name]
        require(record['book']==digest(BOOK) and record['complete'] and record['offset']==start)
        require(record['hashes']==[engines[1],engines[opp]] and record['opening_pairs']==n)
        require(sum(record['pair_histogram'])==n and record['jobs']==(1 if opp==2 else 2))
        require(record['requested_ms']==(150 if opp==2 else None))
        require(record['nodes_per_move']==(None if opp==2 else 12000))
        results[name]=count_escapes(name,record,replay[name])
    tactics=load(HERE/'tactics.json')
    require(tactics['source']==digest(HERE/'escape-external.pgn'))
    require(tactics['turns']==results['escape-external']['turns'][0])
    chances=[r for g in tactics['records'] for r in g['turns']]
    delays=[s for g in tactics['records'] for s in g['escapes']]
    require(audit(HERE,load(HERE/'costs.json'))==load(HERE/'review.json'))
    return dict(archive=current['archive'],plies=sum(m['plies'] for m in results.values()),
                short_wins=sum(bool(t['win']) for t in chances),
                avoidable=sum(bool(t['safe']) for t in chances),
                delay=sum(bool(s['tracked']) for s in delays),matches=results)


if __name__=='__main__':
    print(json.dumps(report(),indent=2))
