"""Sample legal positions independently of either build. WDL uses local Syzygy."""
import json,random,sys
import chess,chess.syzygy
from pathlib import Path

def sample(tb,kind,turn,n,seed):
    rng=random.Random(seed)
    seen=set()
    out=[]
    for _ in range(1200000):
        pawn=rng.randrange(8,48 if turn else 56)
        if pawn%8>=4: continue
        king=rng.randrange(64)
        piece=rng.choice(list(chess.scan_forward(chess.BB_KING_ATTACKS[king]))) if turn else rng.randrange(64)
        enemy=rng.randrange(64)
        key=(pawn,king,piece,enemy)
        if len(set(key))<4 or key in seen: continue
        seen.add(key)
        b=chess.Board.empty()
        b.turn=turn
        for sq,k,c in [(king,chess.KING,True),(pawn,chess.PAWN,True),(enemy,chess.KING,False),(piece,kind,False)]:
            b.set_piece_at(sq,chess.Piece(k,c))
        if not b.is_valid():continue
        if turn and not b.is_legal(chess.Move(king,piece)):continue
        result=tb.probe_wdl(b)
        if result not in [0,2]:continue
        options=list(b.legal_moves)
        if len(options)<3: continue
        good=[]
        for move in options:
            b.push(move)
            val=-tb.probe_wdl(b)
            b.pop()
            if val>result: raise ValueError('inconsistent parent and child')
            if val==result:good.append(move)
            if len(good)>1:break
        if len(good)!=1:continue
        best=good[0]
        flip=bool(len(out)%2)
        if flip:
            b=b.mirror()
            best=chess.Move(best.from_square^56,best.to_square^56)
        if tb.probe_wdl(b)!=result or not b.is_legal(best):raise ValueError('mirror')
        group=chess.piece_symbol(kind)+('p' if turn else 'd')
        out.append([b.fen(),group,result,best.uci()])
        if len(out)==n:return out
    raise ValueError((kind,turn,len(out)))

if __name__=='__main__':
    with chess.syzygy.open_tablebase(sys.argv[1]) as tables:
        key=int(sys.argv[2])
        rows=sample(tables,[chess.KNIGHT,chess.BISHOP,chess.ROOK][key//2],key%2==0,256,92310+key)
        print(json.dumps(rows,indent=1))
