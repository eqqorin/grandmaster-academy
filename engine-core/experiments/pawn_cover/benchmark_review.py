"""Revisit every historical answer-key miss without using any position in the engine."""
from contextlib import ExitStack
from pathlib import Path
import sys

import chess.engine
from reference import digest, configure, analyze
from research import read, write


def measure(epd, trial, ref):
    sample=read('benchmark')
    if [digest(trial),digest(ref)]!=sample['sha256'][1:]:
        raise ValueError('Engine mismatch')
    records=[]
    with ExitStack() as stack:
        c,sf=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p),timeout=180))
              for p in (trial,ref)]
        configure(c)
        configure(sf,True)
        for line,r in zip(epd.read_text().strip().splitlines(),sample['records'],strict=True):
            b=chess.Board()
            info=b.set_epd(line)
            if r['id']!=info['id']:
                raise ValueError('Invalid test order')
            if r['searches'][1]['hit']:
                continue
            played=b.parse_uci(r['searches'][1]['move'])
            target=info['bm'][0]
            if target==played:
                raise ValueError('Miss mismatch')
            _,pv=analyze(c,b,500000)
            best,line=analyze(sf,b,500000)
            ratings={}
            for token in (target,played,pv[0],line[0]):
                if token.uci() not in ratings:
                    ratings[token.uci()]=analyze(sf,b,500000,token)[0]
            delta=ratings[target.uci()]-ratings[played.uci()]
            row=dict(id=r['id'],pawn=b.piece_type_at(target.from_square)==chess.PAWN,
                     deeper=pv[0].uci(),recovered=pv[0]==target,
                     reference=line[0].uci(),reference_cp=best,forced_cp=ratings,
                     key_minus_original=delta)
            print(r['id'],delta,b.san(pv[0]),b.san(line[0]),row['recovered'],flush=True)
            records.append(row)
    return dict(sha256=sample['sha256'][1:],nodes=500000,records=records)


if __name__=='__main__':
    write('benchmark_review',measure(*(Path(p).resolve() for p in sys.argv[1:])))
