"""Check the final fallback and preserve both earlier attempts for comparison."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys
import chess.engine
from short_clock import HERE
from assess import STOCKFISH, analyze, configure, digest, result


def confirm(paths):
    original=json.loads((HERE/'fallback.json').read_text())
    decisions=json.loads((HERE/'decisions.json').read_text())['decisions']
    baseline=json.loads((HERE/'baseline.json').read_text())['cases']
    if digest(paths[-1])!=STOCKFISH or original['sha256'][-1]!=STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    changes=[]
    completed=0
    with ExitStack() as stack:
        default,trial,ref=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=120))
                         for p in paths]
        configure(default)
        configure(trial)
        settings=configure(ref,True)
        for i,r in enumerate(original['rows']):
            b=chess.Board()
            for t in r['moves'].split():
                b.push_uci(t)
            if b.fen()!=r['fen']:
                raise ValueError('Position mismatch')
            move=result(default,b,1)
            # The root static score can differ under king-defense even when
            # no iteration completes. Preserve both scores for WASM parity.
            experimental=result(trial,b,1)
            same=all(move[k]==experimental[k] for k in ('depth','pv','move','san','nodes'))
            if not same or move['depth']:
                raise ValueError('Expected identical emergency choices')
            name=move['san']
            score=r['reference'].get(name)
            if score is None:
                cp,line=analyze(ref,b,300000,b.parse_san(name))
                score=dict(cp=cp,line=b.variation_san(line[:10]))
            record=dict(index=i,final=move,experimental=experimental,reference=score)
            if i<6:
                for step in baseline[i]['searches'][1:]:
                    if result(default,b,step['budget'])!=step['new']:
                        raise ValueError('Completed search changed')
                    completed+=1
            if i in (3,4):
                for step in decisions[i-3]['sweep']:
                    if result(trial,b,step['nodes'])!=step['trial']:
                        raise ValueError('Development decision changed')
                    completed+=1
            if move!=r['choices'][-1]:
                print('changed',i,name,score['cp'],flush=True)
            changes.append(record)
    return dict(sha256=list(map(digest,paths)),settings=settings,completed=completed,
                rows=changes,reference_nodes=300000)


if __name__=='__main__':
    data=confirm([Path(p).resolve() for p in sys.argv[1:]])
    (HERE/'confirm.json').write_text(json.dumps(data,indent=2)+'\n')
