"""Reconcile all PGN outcomes, replay counts and clock samples for this study."""
from collections import Counter
from statistics import median
from pathlib import Path
import json
import chess.pgn
from verify import here, hashes, digest, require, schedule


def read(name):
    return json.loads((here/(name+'.json')).read_text())


def series(tag):
    normal=tag=='start'
    log=here/(tag+'.jsonl')
    pgn=here/(tag+'.pgn')
    records=list(map(json.loads,log.read_text().splitlines()))
    if normal:
        manifest=read('standard')
        turns=[row['game'] for row in records]
        clock=1000
        pair_count=1
        identity=hashes['history']
    else:
        manifest=read(tag)[tag]
        turns=[g for row in records[1:-1] for g in row['games']]
        clock=manifest['requested_ms']
        pair_count=manifest['opening_pairs']
        identity=manifest['hashes'][0]
    require(digest(log)==manifest['log_sha256'] and digest(pgn)==manifest['pgn_sha256'])
    require(len(turns)==pair_count*2)
    side=[Counter(),Counter()]
    endings=Counter()
    plies=0
    elapsed=[[],[]]
    depth=[[],[]]
    with pgn.open() as stream:
        for row in turns:
            game=chess.pgn.read_game(stream)
            require(game is not None and not game.errors)
            board=game.end().board()
            white=row['white']==0
            require(game.headers['White' if white else 'Black'].endswith('('+identity[:12]+')'))
            if clock:
                require(game.headers['Black' if white else 'White']=='Stockfish 19 ('+hashes['reference'][:12]+')')
                require(game.headers['ReferenceSkill']=='20' and game.headers['ReferenceLimitStrength']=='false')
                require(game.headers['ReferenceThreads']=='1' and game.headers['Ponder']=='false')
            reason=row['termination']
            endings[reason]+=1
            plies+=board.ply()
            points=row['score']
            require(points in [0,0.5,1])
            side[row['white']][{0:'losses',0.5:'draws',1:'wins'}[points]]+=1
            for i in [0,1]:
                elapsed[i]+=row['elapsed_ms'][i]
                positions=row['search'][i^row['white']::2]
                require(len(positions)==len(row['elapsed_ms'][i]))
                depth[i]+=[r[1] for r in positions]
        require(chess.pgn.read_game(stream) is None)
    total=side[0]+side[1]
    for key in ['wins','draws','losses']:
        require(total[key]==manifest[key])
    if not normal:
        js=read(tag+'-replay')[tag]
        require(js['plies']==plies and js['games']==len(turns))
        require(all(js[k]==manifest[k] for k in ['wins','draws','losses']))
    timing=[dict(turns=len(e),median_ms=round(median(e),2),max_ms=max(e),
                 twice_budget=sum(t>=2*clock for t in e) if clock else None,
                 minimum_depth=min(d),zero_depth=d.count(0)) for e,d in zip(elapsed,depth)]
    return dict(games=len(turns),plies=plies,white=side[0],black=side[1],results=total,
                termination=endings,reference_ms=clock,timing=timing,sha256=digest(pgn))


if __name__=='__main__':
    groups={tag:series(tag) for tag in [*schedule,'start','combined-parent','combined-external','revised-parent']}
    external={key:Counter() for key in ['history','pressure','combined','revised']}
    for tag,data in groups.items():
        if data['reference_ms']:
            external['history' if tag=='start' else tag.split('-')[0]].update(data['results'])
    games=sum(group['games'] for group in groups.values())
    require(games==630 and sum(sum(c.values()) for c in external.values())==86)
    require(read('verified')['games']==68 and read('deeper-verified')['games']==16)
    print(json.dumps(dict(games=games,plies=sum(g['plies'] for g in groups.values()),
                          versus_stockfish=external,matches=groups),indent=2))
