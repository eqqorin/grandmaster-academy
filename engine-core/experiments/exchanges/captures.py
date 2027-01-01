"""Choose independent transitions into solved pawn endings. Only the child needs WDL."""
from collections import Counter
import json,random,sys
from pathlib import Path
import chess,chess.syzygy

def collect(tb,count):
    rng=random.Random(3741109+count)
    goals=Counter()
    seen=set()
    rows=[]
    for attempt in range(1200000):
        pawns=sorted(rng.sample(range(8,56),count))
        king,enemy=rng.sample(range(64),2)
        if king in pawns or enemy in pawns or chess.square_distance(king,enemy)<2:continue
        b=chess.Board.empty()
        b.turn=False
        b.set_piece_at(king,chess.Piece(chess.KING,True))
        b.set_piece_at(enemy,chess.Piece(chess.KING,False))
        for p in pawns:b.set_piece_at(p,chess.Piece(chess.PAWN,True))
        if not b.is_valid() or b.is_game_over():continue
        target=-tb.probe_wdl(b)
        if target not in (0,2) or goals[target]>=1024:continue
        key=min(b.board_fen(),b.transform(chess.flip_horizontal).board_fen())
        if key in seen:continue
        dest=rng.choice([king,*pawns])
        frm=rng.choice(list(chess.scan_forward(chess.BB_KING_ATTACKS[dest])))
        if b.piece_at(frm):continue
        child=b.copy()
        b.turn=True
        b.set_piece_at(frm,b.piece_at(dest))
        b.set_piece_at(dest,chess.Piece(rng.choice([chess.KNIGHT,chess.BISHOP,chess.ROOK,chess.QUEEN]),False))
        move=chess.Move(frm,dest)
        if not b.is_valid() or not b.is_legal(move):continue
        if goals[target]%2:
            b=b.mirror()
            child=child.mirror()
            move=chess.Move(frm^56,dest^56)
        if not b.is_valid() or not b.is_legal(move):raise ValueError('illegal reversal')
        fen=b.fen()
        b.push(move)
        if b.board_fen()!=child.board_fen() or b.turn!=child.turn or b.halfmove_clock or -tb.probe_wdl(b)!=target:
            raise ValueError('transition')
        rows.append([fen,move.uci(),count,target])
        goals[target]+=1
        seen.add(key)
        if len(rows)==2048:
            print(count,attempt,goals,file=sys.stderr)
            return rows
    raise ValueError((count,goals))

if __name__=='__main__':
    with chess.syzygy.open_tablebase(sys.argv[1]) as tb:
        rows=collect(tb,1)+collect(tb,2)
        print('[\n'+',\n'.join(map(json.dumps,rows))+'\n]')
