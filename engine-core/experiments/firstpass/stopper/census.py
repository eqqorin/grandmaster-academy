"""Offline study of rook-file pawn blocks. Scan every external game through move 25."""
import json
import chess
import chess.pgn
import sys
from pathlib import Path
from hashlib import sha256

HERE=Path(__file__).resolve().parent
DATA=Path('engine-core/experiments/firstpass').resolve()


def require(condition):
    if not condition:
        raise ValueError('Unexpected census input')


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def load(p):
    return json.loads(p.read_text())


def candidates(b):
    side=b.turn
    k=b.king(side)
    col=chess.square_file(k)
    if col not in (0,1,6,7) or (chess.square_rank(k) if side else 7-chess.square_rank(k))>1:
        return
    file=0 if col<2 else 7
    rook_file=chess.BB_FILES[file]
    step=8 if side else -8
    if not b.pieces_mask(chess.QUEEN,not side):
        return
    for to in chess.scan_forward(b.pieces_mask(chess.PAWN,not side)&rook_file):
        if not 2<=(chess.square_rank(to) if side else 7-chess.square_rank(to))<=4:
            continue
        block=to-step
        if b.piece_at(block):
            continue
        for origin in (block-step,block-step-step):
            if not 0<=origin<64 or b.piece_at(origin)!=chess.Piece(chess.PAWN,side):
                continue
            m=chess.Move(origin,block)
            if not b.is_legal(m):
                continue
            rooks=b.pieces_mask(chess.ROOK,not side)&rook_file
            backed=any((r-to)*step>0 and not chess.between(to,r)&b.occupied for r in chess.scan_forward(rooks))
            yield m,backed


def collect():
    reports=load(DATA/'all-external.json')['reports']
    counter=0
    records=[]
    for r in reports:
        paths=[p for p in DATA.parent.rglob(r['pgn']) if digest(p)==r['pgn_sha256']]
        require(len(paths)==1)
        with paths[0].open() as f:
            for game in range(2*r['pairs']):
                g=chess.pgn.read_game(f)
                require(g and not g.errors and 'Stockfish' in (g.headers['White']+g.headers['Black']))
                cf='Stockfish' not in g.headers['White']
                counter+=1
                b=g.board()
                for ply,played in enumerate(g.mainline_moves(),1):
                    if ply>50:
                        break
                    if ply>=17:
                        for block,backed in candidates(b):
                            records.append(dict(source=r['pgn'],game=game+1,rd=int(g.headers['Round']),
                                          ply=ply,cf=b.turn==cf,backed=backed,played=b.san(played),
                                          block=b.san(block),fen=b.fen(),line=' '.join(m.uci() for m in b.move_stack)))
                    b.push(played)
            require(chess.pgn.read_game(f) is None)
    require(counter==584)
    return dict(archive=digest(DATA/'all-external.json'),rows=records)


if __name__=='__main__':
    print(json.dumps(collect(),indent=2))
