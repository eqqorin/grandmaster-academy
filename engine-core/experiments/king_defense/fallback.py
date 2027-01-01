"""Measure the new emergency rule on six examples and the untouched paired starts."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys
import chess.engine
from short_clock import HERE,cases
from selection import board
from assess import STOCKFISH, analyze, configure, digest, result


def run(paths):
    prior=json.loads((HERE/'baseline.json').read_text())
    roots=json.loads((HERE/'positions.json').read_text())
    hashes=list(map(digest,paths))
    if hashes[:2]!=prior['sha256'] or hashes[-1]!=STOCKFISH:
        raise ValueError('Inconsistent control builds')
    positions=list(cases())+[board(r) for r in roots[48:]]
    rows=[]
    with ExitStack() as stack:
        players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120))
                 for p in paths]
        settings=configure(players[-1],True)
        for e in players[:-1]:
            configure(e)
        for i,b in enumerate(positions):
            choices=[result(e,b,1) for e in players[:-1]]
            if any(v['depth'] or v['nodes']!=1 for v in choices):
                raise ValueError('Expected no completed search')
            if i<6:
                before=prior['cases'][i]['searches'][0]
                if choices[:2]!=[before['old'],before['new']]:
                    raise ValueError('Could not reproduce earlier decision')
            evaluations={}
            for v in choices:
                if v['san'] not in evaluations:
                    cp,line=analyze(players[-1],b,300000,b.parse_uci(v['move']))
                    evaluations[v['san']]=dict(cp=cp,line=b.variation_san(line[:10]))
            row=dict(fen=b.fen(),moves=' '.join(m.uci() for m in b.move_stack),
                     choices=choices,reference=evaluations)
            print(i,[(v['san'],evaluations[v['san']]['cp']) for v in choices],flush=True)
            rows.append(row)
    return dict(sha256=hashes,settings=settings,reference_nodes=300000,
                order=['previous','first','revised'],rows=rows)


if __name__=='__main__':
    data=run([Path(p).resolve() for p in sys.argv[1:]])
    (HERE/'fallback.json').write_text(json.dumps(data,indent=2)+'\n')
