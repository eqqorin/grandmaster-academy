"""Find unseen emergency positions. Generate labels with python-chess only."""
from pathlib import Path
import json,chess
here=Path(__file__).resolve().parent
def mates(b):
    out=[]
    for m in b.legal_moves:
        if not b.gives_check(m):continue
        b.push(m)
        if b.is_checkmate():out.append(m.uci())
        b.pop()
    return sorted(out)
def cases():
    puzzle=json.loads((here.parents[2]/'assets/problems.json').read_text())
    seen=set()
    for key,fen,solution,_,theme,*_ in puzzle:
        if theme!='mateIn1' or fen in seen:continue
        b=chess.Board(fen)
        good=mates(b)
        assert solution[0] in good
        seen.add(fen)
        yield dict(origin=key,fen=fen,mate=good)
    for path in sorted((here.parent/'breakthrough').glob('*.pgn')):
        if path.stem=='development':continue
        import chess.pgn as pgn
        with path.open() as stream:
            k=0
            while (g:=pgn.read_game(stream)) is not None:
                k+=1
                assert not g.errors
                b=g.end().board()
                if not b.is_checkmate():continue
                b.pop()
                if b.fen() not in seen:
                    yield dict(origin=path.stem+'/'+str(k),fen=b.fen(),mate=mates(b))
                    seen.add(b.fen())
                b.pop()
                if b.fen() in seen or mates(b):continue
                good=[]
                for m in b.legal_moves:
                    b.push(m)
                    if b.is_game_over() or b.is_fifty_moves() or not mates(b):good.append(m.uci())
                    b.pop()
                if good:
                    seen.add(b.fen())
                    yield dict(origin=path.stem+'/'+str(k),fen=b.fen(),safe=sorted(good))

def defend(rows):
    # Synthetic defense task. Give the threatened side a move first.
    # Keep positions with at least one losing reply and one alternative.
    seen={r['fen'] for r in rows}
    for r in rows:
        if 'mate' not in r:continue
        b=chess.Board(r['fen'])
        b.turn=not b.turn
        b.ep_square=None
        b.halfmove_clock=0
        if not b.is_valid() or b.fen() in seen or mates(b):continue
        good=[]
        for move in b.legal_moves:
            b.push(move)
            if not mates(b):good.append(move.uci())
            b.pop()
        if good and len(good)<b.legal_moves.count():
            seen.add(b.fen())
            yield dict(origin='defend:'+r['origin'],fen=b.fen(),safe=sorted(good))
if __name__=='__main__':
    rows=list(cases())
    print(json.dumps(rows+list(defend(rows)),separators=(',',':')))
