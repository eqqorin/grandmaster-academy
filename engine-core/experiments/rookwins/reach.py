"""Measure how often the material transition actually occurred on the board."""
import json
import sys
from pathlib import Path

import chess.pgn
import chess.syzygy
from common import HERE,load,digest,require


def locate(board):
    if board.castling_rights or board.ep_square is not None or board.occupied.bit_count()!=4:
        return None
    if not board.pawns or not board.rooks:
        return None
    side=bool(board.pawns&board.occupied_co[chess.WHITE])
    if board.rooks&board.occupied_co[side]:
        return None
    p=chess.lsb(board.pawns)
    flip=(0 if side else 56)^(7 if p%8>=4 else 0)
    p^=flip
    w=board.king(side)^flip
    b=board.king(not side)^flip
    r=chess.lsb(board.rooks)^flip
    return ((((p//8-1)*4+p%8)*64+w)*64+b)*128+r*2+int(board.turn!=side)


def audit(tag,flags,tb):
    path=HERE/(tag+'.pgn')
    info=load(HERE/'matches.json')[tag]
    require(digest(path)==info['pgn_sha256'])
    diagrams=hits=games=with_hits=with_positions=0
    examples=[]
    with path.open() as f:
        while (g:=chess.pgn.read_game(f)) is not None:
            games+=1
            require(not g.errors)
            b=g.board()
            seen=hit=False
            for m in g.mainline_moves():
                b.push(m)
                idx=locate(b)
                if idx is None:
                    continue
                diagrams+=1
                marked=bool(flags[idx//8]&(1<<(idx%8))) and idx%2==0 and b.halfmove_clock==0
                value=tb.probe_wdl(b)
                require(not marked or value==(2 if b.turn==bool(b.rooks&b.occupied_co[chess.WHITE]) else -2))
                if not seen or (not hit and marked):
                    examples.append(dict(game=games,ply=b.ply(),fen=b.fen(),marked=marked,wdl=value))
                hits+=int(marked)
                seen=True
                hit|=marked
            with_positions+=int(seen)
            with_hits+=int(hit)
    require(games==2*info['opening_pairs'])
    return dict(games=games,with_material=with_positions,with_flags=with_hits,
                positions=diagrams,flagged=hits,examples=examples)


if __name__=='__main__':
    path=Path(sys.argv[1])
    require(digest(path)==load(HERE/'lock.json')['table'])
    with chess.syzygy.open_tablebase(sys.argv[2]) as bases:
        print(json.dumps({k:audit(k,path.read_bytes(),bases) for k in load(HERE/'matches.json')},indent=2))
