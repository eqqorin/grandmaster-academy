"""Check the two alternative mate lines without querying either chess engine."""
from pathlib import Path
import chess
import json,sys
from sampling import digest,require


def proof(d):
    case=d/'trial/tests/tactics.rs'
    text=case.read_text()
    failure=(d/'unguarded.log').read_text()
    fen='7k/8/5K2/8/8/8/8/5Q2 w - - 0 1'
    require(fen in text and 'mate_in_two_and_signed_distance_for_defender ... FAILED' in failure)
    require('left: Some("f6f7")' in failure and 'right: Some("f1g1")' in failure)
    board=chess.Board(fen)
    require(board.is_valid() and not board.is_game_over())
    winners={}
    moves=list(board.legal_moves)
    for move in sorted(moves,key=lambda m:m.uci()):
        board.push(move)
        require(not board.is_checkmate())
        defenses={}
        for reply in board.legal_moves:
            board.push(reply)
            finishes=[]
            for m in board.legal_moves:
                board.push(m)
                if board.is_checkmate():
                    finishes.append(m.uci())
                board.pop()
            defenses[reply.uci()]=sorted(finishes)
            board.pop()
        if defenses and all(defenses.values()):
            winners[move.uci()]=defenses
        board.pop()
    require({'f6f7','f1g1'}<=winners.keys())
    return dict(test=digest(case),fen=fen,choices=len(moves),expected='f1g1',unguarded='f6f7',mates=winners)


if __name__=='__main__':
    print(json.dumps(proof(Path(sys.argv[1])),indent=2))
