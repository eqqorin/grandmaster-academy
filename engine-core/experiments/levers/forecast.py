"""Estimate availability of a same-game PV backup on the complete external set.

Recorded PVs do not exist. Reconstruct the original search with its observed
node limit. A match requires the previous emitted move, depth and count, the
actual reply, and a legal third ply. Never infer that it was searched live.
"""
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn
from branches_cf import HERE, load, require, digest, configure


def decisions():
    p=HERE/'levers-external.pgn'
    log=p.with_suffix('.jsonl')
    ref=load(HERE/'matches.json')['levers-external']
    require(digest(p)==ref['pgn_sha256'] and digest(log)==ref['log_sha256'])
    with p.open() as stream:
        for pair in list(map(json.loads,log.read_text().splitlines()))[1:-1]:
            for g in pair['games']:
                game=chess.pgn.read_game(stream)
                require(game and not game.errors and int(game.headers['Round'])==pair['index']+1)
                b=game.board()
                moves=list(game.mainline_moves())
                require([x.uci() for x in moves[16:]]==g['moves'].split())
                for j,m in enumerate(moves):
                    if j>=16 and (j%2)==g['white'] and j+2<len(moves):
                        yield b.copy(),dict(round=pair['index']+1,ply=j+3,
                            history=[x.uci() for x in moves[j:j+3]],
                            prior=g['search'][j-16],current=g['search'][j-14])
                    b.push(m)
        require(chess.pgn.read_game(stream) is None)


def collect(engine):
    require(digest(engine)==load(HERE/'screen.json')['engines'][1])
    rows=[]
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()),timeout=120) as cf:
        configure(cf)
        for b,info in decisions():
            n,depth=info['prior']
            if not n or not depth:
                rows.append([0,0,[]])
                continue
            result=cf.analyse(b,chess.engine.Limit(nodes=n),game=object())
            rows.append([result['nodes'],result['depth'],[m.uci() for m in result['pv'][:3]]])
    return dict(engine=digest(engine),ledger=digest(HERE/'levers-external.jsonl'),traces=rows)


def audit(d):
    require(d['engine']==load(HERE/'screen.json')['engines'][1])
    require(d['ledger']==digest(HERE/'levers-external.jsonl'))
    out=dict(turns=0,no_prior_search=0,reproduced=0,reply_match=0,available=0,
             available_nonzero=0,same_as_next_search=0,stalls=[])
    for (b,i),(nodes,depth,trace) in zip(decisions(),d['traces'],strict=True):
        out['turns']+=1
        prior=i['prior']
        require(0<=nodes<=prior[0] and len(trace)<=3)
        for u in trace:
            b.push_uci(u)
        if not all(prior):
            require([nodes,depth,trace]==[0,0,[]])
            out['no_prior_search']+=1
        reproduced=[nodes,depth]==prior and trace[:1]==i['history'][:1]
        reply=reproduced and trace[:2]==i['history'][:2]
        available=reply and len(trace)==3
        out['reproduced']+=int(reproduced)
        out['reply_match']+=int(reply)
        out['available']+=int(available)
        if not all(i['current']):
            out['stalls'].append(dict(**i,replay=trace,usable=available))
        elif available:
            out['available_nonzero']+=1
            out['same_as_next_search']+=int(trace==i['history'])
    require(len(out['stalls'])==3)
    return out


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'prior.json')),indent=2))
    else:
        report=collect(Path(sys.argv[1]))
        audit(report)
        print(json.dumps(report,separators=(',',':')))
