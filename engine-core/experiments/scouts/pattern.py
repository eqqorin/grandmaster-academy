"""Count a proposed king-attack pattern on archived synthetic games. No tuning."""
import json
from pathlib import Path
import subprocess
import sys

import chess
import chess.pgn

from focus import HERE, digest
from opening import SOURCE


def exposed(b):
    side = b.turn
    king = b.king(side)
    rank = chess.square_rank(king) if side else 7-chess.square_rank(king)
    return (b.occupied.bit_count()>=12 and rank<=1
            and any(chess.square_distance(king,q)<=4 for q in b.pieces(chess.QUEEN,not side))
            and any(abs(chess.square_file(r)-chess.square_file(king))<=2 and
                    (chess.square_rank(r) if side else 7-chess.square_rank(r))<=2
                    for r in b.pieces(chess.ROOK,not side)))


def inspect(exe, folder, prefix):
    tag = prefix+'-external'
    m = json.loads((folder/'matches.json').read_text())[tag]
    pgn = folder/(tag+'.pgn')
    if digest(pgn)!=m['pgn_sha256']:
        raise ValueError('PGN hash')
    candidate = m['engines'][0]+' ('+m['hashes'][0][:12]+')'
    skip = hits = turns = games = 0
    data = []
    with pgn.open() as f:
        while game:=chess.pgn.read_game(f):
            if game.errors or sum(game.headers[s]==candidate for s in ['White','Black'])!=1:
                raise ValueError('PGN mismatch')
            white = game.headers['White']==candidate
            discovery = prefix=='race' and white and game.headers['Round']=='5'
            b = game.board()
            seen = False
            games+=int(not discovery)
            for i,move in enumerate(game.mainline_moves()):
                if i>=16 and b.turn==white:
                    if discovery:
                        skip+=1
                    else:
                        turns+=1
                        if exposed(b):
                            seen=True
                            data.append(dict(round=game.headers['Round'],white=white,ply=i+1,
                                             in_check=b.is_check(),fen=b.fen()))
                b.push(move)
            hits+=int(seen)
    if turns+skip!=m['turns'][0]:
        raise ValueError('Wrong sample size')
    scores = subprocess.run([exe],input=''.join(r['fen']+'\n' for r in data),capture_output=True,
                            check=True,text=True).stdout.splitlines()
    for item,score in zip(data,scores,strict=True):
        _,cp,v = score.split(' ',2)
        raw = json.loads(v)
        s = 1 if item['white'] else -1
        item.update(king_units=s*(raw[3]+raw[6]),static_cp=s*int(cp))
    return dict(source=tag,pgn=m['pgn_sha256'],games=games,turns=turns,
                excluded=skip,with_pattern=hits,matched=len(data),
                positive=sum(r['king_units']>0 for r in data),rows=data)


def survey(exe):
    last = json.loads((HERE/'bishop.json').read_text())['line'][-1]['fen']
    if not exposed(chess.Board(last)):
        raise ValueError('Discovery case missing')
    records = [inspect(exe,HERE.parent/path,name) for path,name in SOURCE]
    summary = {k:sum(r[k] for r in records) for k in
               ['games','turns','excluded','with_pattern','matched','positive']}
    unique = {r['fen'].rsplit(' ',2)[0]:r['king_units'] for t in records for r in t['rows']}
    summary.update(distinct=len(unique),positive_distinct=sum(v>0 for v in unique.values()))
    return dict(summary=summary,units_per_cp=24,records=records)


if __name__=='__main__':
    print(json.dumps(survey(Path(sys.argv[1]).resolve()),indent=2))
