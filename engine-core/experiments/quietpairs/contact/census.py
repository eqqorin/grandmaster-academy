"""Offline census of supported knight threats against the just-castled king."""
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
    enemy=b.turn
    for castle in b.generate_castling_moves():
        child=b.copy(stack=False)
        child.push(castle)
        ring=chess.BB_KING_ATTACKS[child.king(enemy)]
        pieces=child.occupied_co[enemy]&~child.kings
        for reply in child.generate_legal_moves(from_mask=child.knights,to_mask=~child.occupied):
            attacks=chess.BB_KNIGHT_ATTACKS[reply.to_square]
            if (attacks&ring) and (attacks&pieces):
                yield b.san(castle),child.san(reply)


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
                    if ply>=17 and b.turn==cf:
                        for castle,reply in candidates(b):
                            records.append(dict(source=r['pgn'],game=game+1,rd=int(g.headers['Round']),
                                          ply=ply,castle=castle,reply=reply,played=b.san(played),
                                          fen=b.fen(),line=' '.join(m.uci() for m in b.move_stack)))
                    b.push(played)
            require(chess.pgn.read_game(f) is None)
    require(counter==584)
    return dict(archive=digest(DATA/'all-external.json'),rows=records)


if __name__=='__main__':
    print(json.dumps(collect(),indent=2))
