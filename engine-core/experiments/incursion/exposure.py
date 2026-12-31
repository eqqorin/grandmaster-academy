"""Count how often the new geometry matched actual post-book turns in both sets."""
from pathlib import Path
import json
import chess.pgn
from screen import exposed, digest

HERE = Path(__file__).resolve().parent


def audit(tag,meta):
    source = HERE / (tag+'.pgn')
    if digest(source)!=meta['pgn_sha256']:
        raise ValueError('PGN')
    candidate = meta['engines'][0]+' ('+meta['hashes'][0][:12]+')'
    covered = []
    turns = total = matches = 0
    with source.open() as f:
        while game:=chess.pgn.read_game(f):
            if game.errors or sum(game.headers[s]==candidate for s in ['White','Black'])!=1:
                raise ValueError('Header')
            total+=1
            side = game.headers['White']==candidate
            b = game.board()
            hits = []
            for i,move in enumerate(game.mainline_moves(),1):
                if i>16 and b.turn==side:
                    turns+=1
                    risk = int(exposed(b))
                    reverse=b.copy(stack=False)
                    reverse.turn = not b.turn
                    offset = 48*(int(exposed(reverse))-risk)
                    if offset:
                        hits.append([i,offset])
                        matches+=1
                b.push(move)
            if hits:
                covered.append(dict(round=game.headers['Round'],white=side,plies=hits))
    if turns!=meta['turns'][0] or total!=meta['opening_pairs']*2:
        raise ValueError('Incomplete turns')
    return dict(total=total,turns=turns,matched=matches,games=len(covered),details=covered)


if __name__=='__main__':
    matches = json.loads((HERE/'matches.json').read_text())
    print(json.dumps({k:audit(k,v) for k,v in matches.items()},indent=2))
