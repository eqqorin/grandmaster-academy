"""Check all actual turns for a claim, mate in one, or an immediate rule draw."""
import json
from trace import here, tasks, require, chess


def check(name,records):
    matches=turns=solved_roots=solved_captures=0
    claims=[]
    draws=[]
    mates=[]
    examples=[]
    def pawns(board):
        return 1<=len(board.piece_map())-2<=2 and board.occupied==(board.pawns|board.kings) and not (
            board.pieces(chess.PAWN,chess.WHITE) and board.pieces(chess.PAWN,chess.BLACK))
    for tag,index,ms,line,record in records:
        b=chess.Board()
        for move in line.split():
            b.push_uci(move)
        us=record['white']==0
        matches+=1
        for token in record['moves'].split():
            if b.turn==us:
                turns+=1
                pos=dict(tag=tag,round=index,ply=b.ply()+1,fen=b.fen(),played=token)
                if b.can_claim_draw():
                    claims.append(pos)
                if chess.popcount(b.occupied)<=4 and pawns(b):
                    solved_roots+=1
                for mv in list(b.legal_moves):
                    capture=b.is_capture(mv)
                    b.push(mv)
                    if b.is_checkmate():
                        mates.append(dict(**pos,alternative=mv.uci()))
                    elif b.is_stalemate() or b.is_insufficient_material() or b.is_fifty_moves() or b.is_repetition(3):
                        draws.append(dict(**pos,alternative=mv.uci()))
                    elif capture and chess.popcount(b.occupied)<=4 and pawns(b):
                        solved_captures+=1
                        if len(examples)<5:
                            examples.append(dict(**pos,alternative=mv.uci()))
                    b.pop()
            b.push_uci(token)
        require(b.is_game_over(claim_draw=True))
    return dict(group=name,games=matches,turns=turns,claimable=claims,immediate_draws=draws,
                mate_in_one=mates,solved_pawn_roots=solved_roots,captures_into_pawn_table=solved_captures,
                examples=examples)


if __name__=='__main__':
    a=check('release',tasks(here.parent/'exchanges',['direct-external','direct-longer']))
    b=check('controls',tasks(here,[f'clock-{i}-{ms}' for i in range(4) for ms in (150,1000)]))
    c=check('initial',tasks(here,['start']))
    print(json.dumps([a,b,c],indent=2))
