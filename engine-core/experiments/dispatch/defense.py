"""Revisit mate threats identified by the independent short-mate checker."""
from pathlib import Path
import json
import sys
import chess.pgn
import chess.engine
from diverge import check, search, digest, require, configure, HERE, load

LIMIT=2400000


def situations():
    t=load(HERE/'tactics.json')
    require(t['source']==digest(HERE/'dispatch-external.pgn'))
    pairs=list(map(json.loads,(HERE/'dispatch-external.jsonl').read_text().splitlines()))[1:-1]
    with (HERE/'dispatch-external.pgn').open() as f:
        for row in t['records']:
            g=chess.pgn.read_game(f)
            rnd=row['round']
            require(int(g.headers['Round'])==rnd and not g.errors)
            game=next(a for a in pairs[rnd-1]['games'] if a['white']==int(row['side']=='b'))
            candidates=[(x['ply'],2,x['safe']) for x in row['turns'] if x['safe']]
            candidates.extend((x['ply'],3,[m for m,mated in x['byMove'] if not mated]) for x in row['escapes'] if x['tracked'])
            for ply,limit,safe in candidates:
                b=g.board()
                moves=list(g.mainline_moves())
                for m in moves[:ply-1]:
                    b.push(m)
                if limit==2:
                    safe=[b.san(b.parse_uci(m)) for m in safe]
                require(b.turn==(row['side']=='w') and all(b.parse_san(m) for m in safe))
                nodes,depth=game['search'][ply-17]
                item=dict(round=rnd,ply=ply,fen=b.fen(),actual=b.san(moves[ply-1]),
                          ending=b.variation_san(moves[ply-1:]),horizon=limit,safe=sorted(safe),
                          nodes=nodes,depth=depth)
                yield b,item


def collect(trial,ref):
    require([digest(trial),digest(ref)]==load(HERE/'screen.json')['engines'][1:])
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(trial.resolve()),timeout=100) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=100) as sf:
        configure(cf)
        require(configure(sf,True)==load(HERE/'verified.json')['reference'])
        for b,item in situations():
            probes=[search(cf,b,n) for n in (item['nodes'],150000,600000,LIMIT)]
            free=search(sf,b,LIMIT)
            options=sorted({free['choice'],item['actual'],*(f['choice'] for f in probes)})
            forced=[search(sf,b,LIMIT,m) for m in options]
            rows.append(dict(item=item,trial=probes,reference=free,checks=forced))
    return rows


def verify(rows):
    out=[]
    for (b,item),row in zip(situations(),rows,strict=True):
        require(item==row['item'])
        check(b,row['reference'],LIMIT)
        for q,n in zip(row['trial'],(item['nodes'],150000,600000,LIMIT),strict=True):
            check(b,q,n)
            require(q['used']<=n)
        options=sorted({row['reference']['choice'],item['actual'],*(f['choice'] for f in row['trial'])})
        require(options==[f['choice'] for f in row['checks']])
        for r in row['checks']:
            check(b,r,LIMIT)
        out.append([item['round'],item['actual'],row['reference']['choice'],
                    [[x['choice'],x['score'],x['depth'],x['used']] for x in row['trial']],
                    {x['choice']:x['score'] for x in row['checks']}])
    return out


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        data=verify(load(HERE/'delays.json'))
    else:
        data=collect(*map(Path,sys.argv[1:]))
        verify(data)
    print(json.dumps(data,indent=2))
