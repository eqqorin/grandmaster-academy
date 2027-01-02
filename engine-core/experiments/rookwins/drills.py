"""Export exactly the seven previously verified improvements as exercises."""
import io
import json
import sys
import chess.pgn
import chess.syzygy
from common import HERE, load, require

GUIDE = (
    "Take the a-pawn before giving a check. White's king needs only one tempo to draw.",
    "The king can collect b7. A rook move gives White time to push the other pawn.",
    "Take b7. The check on f7 lets the white king attack the rook from g6.",
    "Take c7 with the king. A check on the fourth rank lets White improve the king.",
    "Remove the promotion threat. A check allows White a choice of two drawing squares.",
    "Take c7 with the king. The rook check gives White three ways to save the game.",
    "Take a7 now. A rook move gives White time to advance the king.",
)


def moves(board,table):
    results={}
    for m in board.legal_moves:
        p=board.copy()
        p.push(m)
        results[m]=-table.probe_wdl(p)
    return results


def exercises(directory):
    data=load(HERE.parent/'rookhold/captured.json')
    rows=[r for group in ('keys','reserve','fresh') for r in data[group]['changes']]
    require(len(rows)==len({r['fen'] for r in rows})==7)
    with chess.syzygy.open_tablebase(str(directory)) as tb:
        for n,(r,guide) in enumerate(zip(rows,GUIDE,strict=True),1):
            b=chess.Board(r['fen'])
            target=b.parse_san(r['best'])
            other=b.parse_san(r['before'])
            require(b.is_valid() and b.turn==chess.BLACK and r['after']==r['best'])
            values=moves(b,tb)
            require([m for m,v in values.items() if v==2]==[target] and values[other]==0)
            g=chess.pgn.Game()
            g.setup(b)
            g.headers.update(Event="Crownforge endgame study",Site="Offline",
                             Round=str(n),White="Two pawns",Black="Rook")
            g.comment="Black to move. Find the only winning move."
            solution=g.add_variation(target)
            solution.nags.add(chess.pgn.NAG_GOOD_MOVE)
            solution.comment=guide
            missed=g.add_variation(other)
            missed.nags.add(chess.pgn.NAG_MISTAKE)
            b.push(other)
            options=moves(b,tb)
            saves=[m for m,v in options.items() if v==0]
            require(saves and max(options.values())==0)
            missed.comment="Now White can draw."
            for reply in saves:
                child=missed.add_variation(reply)
                child.comment="The only drawing reply." if len(saves)==1 else "Draw."
            yield g


if __name__=='__main__':
    for game in exercises(sys.argv[1]):
        output=str(game)
        again=chess.pgn.read_game(io.StringIO(output))
        require(again and not again.errors and str(again)==output)
        if again.headers['Round']!='1':
            print()
        print(output)
