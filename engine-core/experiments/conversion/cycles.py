"""Legal reversible game histories with a single winning or drawing continuation."""
import chess
import chess.syzygy
import json, random, sys, struct
from pathlib import Path


def cycle(b, chosen):
    """Construct a game starting at the future child and returning to the root."""
    if b.piece_type_at(chosen.from_square)!=chess.KING or b.is_capture(chosen):
        return
    child=b.copy()
    child.push(chosen)
    for first in child.legal_moves:
        if child.piece_type_at(first.from_square)!=chess.KING or child.is_capture(first):
            continue
        seq=[first,chess.Move(chosen.to_square,chosen.from_square),chess.Move(first.to_square,first.from_square)]
        game=child.copy(stack=False)
        for m in seq:
            if m not in game.legal_moves or game.is_capture(m):
                break
            game.push(m)
        else:
            if game.board_fen()!=b.board_fen() or game.is_repetition(2):
                raise ValueError('Bad history')
            return [child.fen(),[m.uci() for m in seq],chosen.uci()]


def generate(vectors,tb):
    rng=random.Random(799211)
    data=list(struct.iter_unpack('8B',vectors))
    rng.shuffle(data)
    samples={}
    seen=set()
    totals=[0]*4
    for p,q,a,b,defending,src,dst,promo in data:
        group=defending+2*(totals[defending]>totals[defending+2])
        if totals[group]>=256:
            continue
        key=min((tuple(sorted((p^f,q^f))),a^f,b^f,defending) for f in (0,7))
        if key in seen:
            continue
        flip=56 if group>=2 else 0
        board=chess.Board.empty()
        board.turn=(group>=2)==bool(defending)
        for sq,kind,color in [(a,6,not flip),(b,6,bool(flip)),(p,1,not flip),(q,1,not flip)]:
            board.set_piece_at(sq^flip,chess.Piece(kind,color))
        if not board.is_valid() or board.legal_moves.count()<3:
            raise ValueError('Bad test position')
        if not defending and (promo or src!=a):
            continue
        only=chess.Move(src^flip,dst^flip)
        if only not in board.legal_moves:
            raise ValueError('Bad move')
        # Attackers can revisit the unique win. Defenders can revisit a
        # losing square, while an alternative draws without repetition.
        candidates=[only] if not defending else [m for m in board.legal_moves if m!=only]
        record=next((c for m in candidates if (c:=cycle(board,m))),None)
        if not record:
            continue
        answers=[]
        for m in board.legal_moves:
            board.push(m)
            value=-tb.probe_wdl(board)
            board.pop()
            if value==(0 if defending else 2):
                answers.append(m)
        assert answers==[only]
        start,moves,loop=record
        if start in samples: continue
        game=chess.Board(start)
        for n in (2,3):
            for uci in [*moves,loop]:
                assert not game.is_game_over(claim_draw=False) and not game.is_repetition(3)
                game.push_uci(uci)
            assert game.is_repetition(n) and game.is_repetition(3)==(n==3)
        samples[start]=dict(group=group,moves=moves,loop=loop,only=only.uci())
        seen.add(key)
        totals[group]+=1
        if min(totals)==256:
            break
    assert len(samples)==1024 and totals==[256]*4,totals
    return samples


if __name__=='__main__':
    with chess.syzygy.open_tablebase(sys.argv[2]) as tb:
        print(json.dumps(generate(Path(sys.argv[1]).read_bytes(),tb),indent=1))
