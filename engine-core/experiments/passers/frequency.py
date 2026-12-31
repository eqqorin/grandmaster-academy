"""Count root positions with a qualifying passer pair in the full-reference corpus."""
from collections import Counter
from hashlib import sha256
from itertools import combinations
import json
from pathlib import Path
import sys

import chess
import chess.pgn

ROOT = Path(__file__).resolve().parent


def eligible(board, side):
    pawns = board.pieces(chess.PAWN, side)
    if len(pawns) < 2:
        return False
    passed = []
    for p in pawns:
        x, y = p % 8, p // 8
        ranks = range(y+1, 8) if side else range(y-1, -1, -1)
        if any(board.piece_type_at(chess.square(x,j)) == chess.PAWN for j in ranks):
            continue
        if any(board.piece_at(chess.square(i,j)) == chess.Piece(chess.PAWN, not side)
               for i in (x-1,x+1) if 0<=i<8 for j in ranks):
            continue
        passed.append((x,y))
    return any(abs(f-x)==1 and abs(r-y)<=2 for (f,r),(x,y) in combinations(passed,2))


def count(archive, entry):
    if sha256(archive.read_bytes()).hexdigest()!=entry['pgn_sha256']:
        raise ValueError("Changed game log")
    games, plies, hits = 0, 0, 0
    counts = Counter()
    with archive.open() as f:
        while game := chess.pgn.read_game(f):
            if game.errors or game.headers['Result']=='*':
                raise ValueError('Invalid game')
            side = game.headers['White'].startswith('gma-engine-')
            if not game.headers['Black' if side else 'White'].startswith('Stockfish 19'):
                raise ValueError("Unexpected reference")
            games += 1
            board=game.board()
            appeared=False
            for move in game.mainline_moves():
                if board.ply()>=16 and board.turn==side:
                    plies+=1
                    own=eligible(board,side)
                    opposing=eligible(board,not side)
                    if own or opposing:
                        appeared=True
                        counts['both' if own and opposing else ('own' if own else 'opposing')] += 1
                board.push(move)
            hits+=appeared
    if games!=entry['pairs']*2:
        raise ValueError("Game count mismatch")
    return dict(pgn=archive.name,games=games,games_with_pair=hits,decisions=plies,qualifying=sum(counts.values()),
                own=counts['own'],opposing=counts['opposing'],both=counts['both'])


def process(folder, manifest):
    log=json.loads((folder/manifest).read_text())
    rows=[]
    for match in log['matches']:
        if folder==ROOT.parent/'threats':
            pgn,=ROOT.parent.glob('*/'+match['pgn'])
        else:
            pgn=folder/match['pgn']
        rows.append(count(pgn,match))
    totals={k:sum(r[k] for r in rows) for k in rows[0] if k!='pgn'}
    if totals['games']!=log['games']:
        raise ValueError("Missing archive")
    return dict(totals=totals,studies=rows)


if __name__=='__main__':
    if sys.argv[1:] == ['previous']:
        result=process(ROOT.parent/'threats','through-defense.json')
    else:
        result=process(Path(sys.argv[1]),'verified.json')
    print(json.dumps(result,indent=2))
