"""Count the six older PGNs separately. They lack the full modern match manifests."""
from collections import Counter
from pathlib import Path
import json
import sys

import chess.pgn
from diagnostic import ROOT,digest
from gauntlet import BOOK,suite


def replay(ref):
    reference_hash = digest(ref)
    if reference_hash != json.loads((ROOT.parent/'quiescence/verified.json').read_text())['sha256']:
        raise ValueError('Unexpected previous host')
    starts = {n+1:b for n,b in suite(0,185)}
    output=[]
    games=set()
    for source in ('full19','focused','search/response-full','search/pulse-full',
                   'search/fastblend-full','residual/delta-external'):
        pgn = ROOT.parent/(source+'.pgn')
        pairs={}
        counts=Counter()
        draws=[]
        with pgn.open() as stream:
            while g:=chess.pgn.read_game(stream):
                h=g.headers
                side='White' if h['White'].startswith('gma-engine-') else 'Black'
                other='Black' if side=='White' else 'White'
                if (g.errors or h[other]!=f'Stockfish 19 ({reference_hash[:12]})'
                        or not h[side].startswith('gma-engine-') or g.board().fen()!=chess.STARTING_FEN):
                    raise ValueError(source)
                number=int(h['Round'])
                b=g.board()
                moves=list(g.mainline_moves())
                if number not in starts:
                    starts[number]=suite(number-1,1)[0][1]
                if moves[:16]!=starts[number].move_stack:
                    raise ValueError('Different opening')
                if (tuple(moves),side,h[side]) in games:
                    raise ValueError('Repeated game')
                games.add((tuple(moves),side,h[side]))
                seen={}
                for m in moves:
                    if b.is_game_over() or b.is_fifty_moves() or b.is_repetition(3) or not b.is_legal(m):
                        raise ValueError('Illegal move or continuation')
                    b.push(m)
                    seen.setdefault(b.fen().rsplit(' ',2)[0],[]).append(b.ply())
                if b.is_checkmate():
                    expected='0-1' if b.turn else '1-0'
                    reason='checkmate'
                elif b.is_repetition(3):
                    expected='1/2-1/2'
                    reason='threefold repetition'
                    draws.append(dict(round=number,side=side,fen=b.fen(),plies=seen[b.fen().rsplit(' ',2)[0]]))
                else:
                    raise ValueError('Unexpected termination')
                if h['Result']!=expected or h['Termination']!=reason:
                    raise ValueError('Wrong score')
                counts['draws' if expected=='1/2-1/2' else
                       'wins' if (expected=='1-0')==(side=='White') else 'losses']+=1
                players=pairs.setdefault((number,h[side]),set())
                if side in players:
                    raise ValueError('Color repeated')
                players.add(side)
        if not pairs or any(len(pair)!=2 for pair in pairs.values()):
            raise ValueError('Incomplete pair')
        output.append(dict(source=pgn.relative_to(ROOT.parent).as_posix(),sha256=digest(pgn),
                           pairs=len(pairs),scores=counts,draws=draws))
    return dict(games=len(games),matches=output)


if __name__=='__main__':
    print(json.dumps(replay(Path(sys.argv[1])),indent=2))
