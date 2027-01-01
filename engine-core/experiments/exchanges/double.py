"""All defined unique wins where king and pawn can take the same piece."""
import json,sys,chess,chess.syzygy
from collections import Counter

def enumerate_wins(db):
    stats=Counter()
    for pawn in range(8,48):
        if pawn%8>=4: continue
        for to in chess.scan_forward(chess.BB_PAWN_ATTACKS[chess.WHITE][pawn]):
            for king in chess.scan_forward(chess.BB_KING_ATTACKS[to]):
                if king==pawn:continue
                for them in range(64):
                    if chess.square_distance(king,them)<2 or chess.square_distance(to,them)<2 or them==pawn:
                        continue
                    b=chess.Board.empty()
                    b.set_piece_at(king,chess.Piece(chess.KING,True))
                    b.set_piece_at(them,chess.Piece(chess.KING,False))
                    b.set_piece_at(pawn,chess.Piece(chess.PAWN,True))
                    if not b.is_valid():continue
                    moves=[chess.Move(start,to) for start in [king,pawn]]
                    for enemy in [chess.KNIGHT,chess.BISHOP,chess.ROOK]:
                        b.set_piece_at(to,chess.Piece(enemy,False))
                        if not b.is_valid() or not all(b.is_legal(m) for m in moves): continue
                        stats['legal']+=1
                        def wins(m):
                            b.push(m)
                            score=db.probe_wdl(b)
                            b.pop()
                            return score==-2
                        good=[m for m in moves if wins(m)]
                        if len(good)!=1:continue
                        stats['different']+=1
                        if any(wins(m) for m in b.legal_moves if m not in moves):continue
                        assert db.probe_wdl(b)==2
                        stats['sole']+=1
                        yield [b.fen(),chess.piece_symbol(enemy),good[0].uci()]
    print(dict(stats),file=sys.stderr)

if __name__=='__main__':
    with chess.syzygy.open_tablebase(sys.argv[1]) as db:
        rows=list(enumerate_wins(db))
        print('[\n'+',\n'.join(map(json.dumps,rows))+'\n]')
