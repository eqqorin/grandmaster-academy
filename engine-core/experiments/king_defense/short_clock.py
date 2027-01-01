"""Alternating paired UCI probes with one long-lived process per build."""
from contextlib import ExitStack
from pathlib import Path
from statistics import median
import json
import sys
import time

import chess.engine

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]
sys.path.insert(0,str(CORE / 'scripts'))
from gauntlet import configure, digest


def cases():
    folder = HERE.parent/'pawn_center'
    report = json.loads((folder/'timing.json').read_text())
    for name in ('normal','unseeded'):
        games = json.loads((folder/(name+'.json')).read_text())['games']
        for row in report['zero_search'][name]:
            game = games[row['game']-1]
            b = chess.Board()
            index = row['ply']-1
            tokens = game['moves'].split()
            for token in tokens[:index]:
                b.push_uci(token)
            if game['search'][index] != [0,0] or b.san(b.parse_uci(tokens[index])) != row['move']:
                raise ValueError('Expected original fallback decision')
            yield b
    for entry in json.loads((folder/'losses.json').read_text())['decisions']:
        b = chess.Board()
        for move in entry['moves'].split():
            b.push_uci(move)
        if b.fen() != entry['fen']:
            raise ValueError('Incorrect history')
        yield b


def play(e,b,ms,game):
    start = time.perf_counter_ns()
    reply = e.play(b,chess.engine.Limit(time=ms/1000),game=game,info=chess.engine.INFO_ALL)
    us = (time.perf_counter_ns()-start)//1000
    info = reply.info
    if reply.move not in b.legal_moves or reply.move!=info['pv'][0]:
        raise ValueError('Missing or illegal move')
    b.variation_san(info['pv'])
    return [us,info['nodes'],info['depth'],reply.move.uci()]


def run(paths):
    positions=list(cases())
    data=dict(sha256=list(map(digest,paths)),fens=[b.fen() for b in positions],
              columns=['wall_us','nodes','depth','move'],groups=[])
    with ExitStack() as stack:
        engines=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=60))
                 for p in paths]
        game=object()
        for e in engines:
            configure(e)
            play(e,positions[0],25,game)
        for ms in (1,2,5,10,25):
            rows=[]
            for i in range(72):
                case=i%len(positions)
                first=(i//len(positions)+case)%2
                pair=[None,None]
                for index in [first,1-first]:
                    pair[index]=play(engines[index],positions[case],ms,game)
                rows.append([case,first,*pair])
            stats=[]
            for index in (2,3):
                times,nodes,depths,_=zip(*(row[index] for row in rows))
                stats.append(dict(median_us=median(times),p95_us=sorted(times)[68],max_us=max(times),
                                  median_nodes=median(nodes),median_depth=median(depths),
                                  zero_nodes=nodes.count(0),zero_depth=depths.count(0)))
            print(ms,stats,flush=True)
            data['groups'].append(dict(ms=ms,stats=stats,rows=rows))
    return data


if __name__=='__main__':
    repeat = sys.argv[1] == '--repeat'
    result=run([Path(p) for p in (sys.argv[2:] if repeat else sys.argv[1:])])
    name='repeat_clock.json' if repeat else 'short_clock.json'
    (HERE/name).write_text(json.dumps(result,separators=(',',':'))+'\n')
