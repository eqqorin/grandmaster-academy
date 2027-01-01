"""Reserve 48 single decisions and 16 paired openings independently of the scores."""
from pathlib import Path
import json
import chess
import chess.pgn
from short_clock import HERE, CORE


def eligible(b):
    if len(b.piece_map())<20 or any(not b.pieces(k,c) for c in chess.COLORS
                                   for k in (chess.QUEEN,chess.ROOK)):
        return False
    for c in chess.COLORS:
        if any(b.is_pinned(c,s) for k in (chess.BISHOP,chess.KNIGHT) for s in b.pieces(k,c)):
            return True
        king=b.king(c)
        if chess.square_rank(king)!=(0 if c else 7):
            continue
        file=chess.square_file(king)
        wing=range(3) if file<3 else range(5,8) if file>4 else ()
        for sq in b.pieces(chess.PAWN,not c):
            if chess.square_file(sq) in wing and 1<=chess.square_rank(sq if c else sq^56)<=4:
                return True
    return False


def board(row):
    b=chess.Board()
    for t in row['moves'].split():
        b.push_uci(t)
    if b.fen()!=row['fen'] or b.is_check() or not eligible(b):
        raise ValueError('Position or history mismatch')
    return b


def key(fen):
    return ' '.join(fen.split()[:4])


def sample():
    seen=set()
    for g in json.loads((HERE.parent/'pawn_center/unseeded.json').read_text())['games']:
        b=chess.Board()
        for token in g['moves'].split():
            b.push_uci(token)
            seen.add(key(b.fen()))
    rows=[]
    for path in [CORE/'book/balanced8.pgn',*sorted(HERE.parent.glob('*/*external.pgn'))]:
        with path.open() as stream:
            number=0
            while g:=chess.pgn.read_game(stream):
                number+=1
                b=g.board()
                if g.errors or b.fen()!=chess.STARTING_FEN:
                    continue
                for m in g.mainline_moves():
                    b.push(m)
                    if b.is_check() or b.is_game_over() or key(b.fen()) in seen or not eligible(b):
                        continue
                    seen.add(key(b.fen()))
                    rows.append(dict(source=str(path.relative_to(CORE)),game=number,
                                     moves=' '.join(t.uci() for t in b.move_stack),fen=b.fen()))
                    if len(rows)==64:
                        return rows
                    break
    raise ValueError('Not enough unused positions')


if __name__=='__main__':
    rows=sample()
    (HERE/'positions.json').write_text(json.dumps(rows,indent=2)+'\n')
    print(len(rows),len({r['source'] for r in rows}))
