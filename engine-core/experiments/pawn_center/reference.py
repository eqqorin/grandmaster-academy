"""Estimate selected alternatives from identical histories with separate reference searches."""
import json
from pathlib import Path
import sys
import chess.engine
from targets import HERE, targets, analyze, configure, STOCKFISH, digest


def run(ref):
    if digest(ref) != STOCKFISH:
        raise ValueError('Wrong Stockfish')
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()),timeout=120) as e:
        settings = configure(e,True)
        probes = []
        for i,b,n,old,goal in targets():
            candidates = [old,goal]
            for file in sys.argv[2:]:
                rows = json.loads((HERE / (file+'.json')).read_text())['records']
                record = next(row for row in rows if row['game']==i)
                candidates.extend(step['san'] for step in record['steps'])
            best, line = analyze(e,b,1000000)
            choices = {}
            for san in dict.fromkeys([b.san(line[0]),*candidates]):
                cp,pv = analyze(e,b,1000000,b.parse_san(san))
                choices[san] = dict(cp=cp,pv=b.variation_san(pv[:12]))
            reply = b.copy()
            reply.push_san(old)
            cp,pv = analyze(e,reply,1000000)
            probes.append(dict(game=i,fen=b.fen(),old=old,goal=goal,best=b.san(line[0]),
                               cp=best,choices=choices,reply=reply.variation_san(pv[:12]),
                               reply_cp=cp))
    return dict(sha256=STOCKFISH, settings=settings, nodes=1000000, probes=probes)


if __name__ == '__main__':
    print(json.dumps(run(Path(sys.argv[1])),indent=2))
