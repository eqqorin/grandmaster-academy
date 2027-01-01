"""Sample legal KPvK positions with a unique win or unique drawing defense."""
import chess
import chess.syzygy
import random
import json
import sys

rng = random.Random(363)
positions = {}
counts = [0, 0]
with chess.syzygy.open_tablebase(sys.argv[1]) as tb:
    while min(counts)<512:
        b=chess.Board.empty()
        attacker, defender, pawn = rng.sample(range(64),3)
        white = rng.choice([True,False])
        b.turn = rng.choice([True,False])
        side = int(b.turn != white)
        if counts[side]>=512 or not 8<=pawn<48:
            continue
        b.set_piece_at(attacker,chess.Piece(chess.KING,white))
        b.set_piece_at(defender,chess.Piece(chess.KING,not white))
        b.set_piece_at(pawn,chess.Piece(chess.PAWN,white))
        if not b.is_valid() or b.is_check() or b.fen() in positions:
            continue
        moves=list(b.legal_moves)
        if len(moves)<3 or any(m.promotion for m in moves):
            continue
        good=[]
        for m in moves:
            b.push(m)
            v=-tb.probe_wdl(b)
            b.pop()
            if v==(0 if side else 2):
                good.append(m.uci())
        if len(good)==1:
            counts[side]+=1
            positions[b.fen()]=[side,good[0]]
print(json.dumps(positions))
