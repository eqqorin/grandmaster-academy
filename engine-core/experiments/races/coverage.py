"""Count actual root positions satisfying the pawn-race condition, not search-tree visits."""
from hashlib import sha256
from pathlib import Path
import json
import chess.pgn

HERE = Path(__file__).resolve().parent


def active(b):
    if len(b.piece_map())>8:
        return False
    return any((s//8>=4 if p.color else s//8<=3) for s,p in b.piece_map().items() if p.piece_type==chess.PAWN)


def check(tag,meta):
    path = HERE / (tag+'.pgn')
    if sha256(path.read_bytes()).hexdigest()!=meta['pgn_sha256']:
        raise ValueError('Changed PGN')
    ident = meta['engines'][0]+' ('+meta['hashes'][0][:12]+')'
    games = turns = hits = matched = 0
    details = []
    with path.open() as src:
        while g:=chess.pgn.read_game(src):
            if g.errors or sum(g.headers[c]==ident for c in ['White','Black'])!=1:
                raise ValueError('Candidate name or moves')
            white = g.headers['White']==ident
            games+=1
            b = g.board()
            plies = []
            ms = list(g.mainline_moves())
            for i,m in enumerate(ms):
                if i>=16 and b.turn==white:
                    turns+=1
                    if active(b):
                        plies.append(i+1)
                        hits+=1
                b.push(m)
            if plies:
                matched+=1
                details.append(dict(round=g.headers['Round'],white=white,plies=plies,last=len(ms)))
    if turns!=meta['turns'][0] or games!=meta['opening_pairs']*2:
        raise ValueError('Incomplete')
    return dict(games=games,turns=turns,matched_games=matched,matched_turns=hits,details=details)


if __name__=='__main__':
    data = json.loads((HERE/'matches.json').read_text())
    print(json.dumps({tag:check(tag,m) for tag,m in data.items()},indent=2))
