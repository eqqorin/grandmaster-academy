from pathlib import Path
import chess, chess.syzygy, sys
data=Path(sys.argv[1]).read_bytes()
assert len(data)==196608
tested=wins=draws=errors=0
with chess.syzygy.open_tablebase(sys.argv[2]) as tb:
 for index,dist in enumerate(data):
    key,them=divmod(index,64)
    key,us=divmod(key,64)
    key,defending=divmod(key,2)
    rank,file=divmod(key,4)
    pawn=8*(rank+1)+file
    if len({pawn,us,them})!=3:continue
    b=chess.Board.empty()
    b.turn=not defending
    b.set_piece_at(us,chess.Piece(chess.KING,True))
    b.set_piece_at(them,chess.Piece(chess.KING,False))
    b.set_piece_at(pawn,chess.Piece(chess.PAWN,True))
    if not b.is_valid():continue
    expected=tb.probe_wdl(b)*(-1 if defending else 1)
    tested+=1
    if expected==2:wins+=1
    if expected==0:draws+=1
    if expected!=2*int(dist>0):
        errors+=1
        if errors<6:print(b.fen(),expected,dist)
print(dict(tested=tested,wins=wins,draws=draws,errors=errors))
assert errors==0
