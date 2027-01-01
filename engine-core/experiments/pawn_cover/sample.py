"""Identify two-square moves of a castled king's front pawn before scoring any games."""
import json
from pathlib import Path
import random
from collections import Counter
import subprocess
import chess
import chess.pgn

HERE = Path(__file__).resolve().parent
CORE = HERE.parents[1]


def key(b):
    return ' '.join(b.fen().split()[:4])


def candidate(b):
    side = b.turn
    k = b.king(side)
    if k is None or k not in ((1, 2, 6) if side else (57, 58, 62)) or b.is_check():
        return None
    if not b.pieces(chess.QUEEN, not side):
        return None
    step = 8 if side else -8
    mv = chess.Move(k+step, k+3*step)
    if b.piece_type_at(mv.from_square)!=chess.PAWN or not b.is_legal(mv):
        return None
    return mv


def features(b, mv):
    enemy = b.occupied_co[not b.turn]
    attacked = b.attackers_mask(not b.turn, mv.to_square)
    threats = chess.BB_PAWN_ATTACKS[b.turn][mv.to_square] & enemy & ~b.pawns
    ring = chess.BB_KING_ATTACKS[b.king(b.turn)]
    ring_pressure = any(b.attackers_mask(not b.turn,sq) & ~b.pawns for sq in chess.scan_forward(ring))
    return ''.join(c for c,v in [('A',attacked),('N',attacked & b.knights),
                                   ('T',threats),('B',threats & b.bishops),
                                   ('R',ring_pressure),('Q',b.pieces(chess.QUEEN,b.turn))]
                   if v)


def scan():
    seen = {key(chess.Board(fen)) for _,fen,*_ in json.loads((CORE.parent/'assets/problems.json').read_text())}
    dev = json.loads((HERE.parent/'knight_checks/repeat.json').read_text())
    for g in dev['games']:
        b = chess.Board()
        for token in g['moves'].split():
            b.push_uci(token)
            seen.add(key(b))
    files = subprocess.check_output(['git','ls-files','book/*.pgn','experiments/*/*.pgn'],
                                    cwd=CORE,text=True).splitlines()
    rows = []
    for path in sorted(files):
        if path.startswith('experiments/pawn_cover/'):
            continue
        with (CORE/path).open() as stream:
            number = 0
            while g := chess.pgn.read_game(stream):
                number += 1
                b = g.board()
                if g.errors or b.fen()!=chess.STARTING_FEN:
                    continue
                for move in g.mainline_moves():
                    b.push(move)
                    mv = candidate(b)
                    if not mv or key(b) in seen or b.is_game_over() or b.is_repetition(3) or b.is_fifty_moves():
                        continue
                    seen.add(key(b))
                    rows.append(dict(source=path, game=number, fen=b.fen(), move=mv.uci(),
                                     features=features(b,mv),
                                     moves=' '.join(m.uci() for m in b.move_stack)))
    random.Random(61937).shuffle(rows)
    return rows



def board(row):
    b=chess.Board()
    for token in row['moves'].split():
        b.push_uci(token)
    if b.fen() != row['fen'] or b.parse_uci(row['move']) != candidate(b):
        raise ValueError('Invalid history')
    return b


def group(b):
    mv = candidate(b)
    if not mv:
        return None
    chase = 'T' in features(b, mv)
    b.push(mv)
    try:
        sq = mv.to_square
        attackers = b.attackers_mask(b.turn,sq) & (b.knights | b.bishops)
        if not attackers or not b.attackers_mask(not b.turn,sq):
            return None
        if not any(b.is_legal(chess.Move(source,sq)) for source in chess.scan_forward(attackers)):
            return None
        return ('b' if b.turn else 'w') + ('N' if attackers & b.knights else 'B') + ('+' if chase else '-')
    finally:
        b.pop()


def select(cases):
    # Equal representation by side, attacking minor and whether the advance
    # attacks an enemy piece. Reserve the last four in each group for games.
    buckets={}
    seen = set()
    for row in cases:
        prefix = tuple(row['moves'].split()[:14])
        game = (row['source'],row['game'])
        if prefix in seen or game in seen:
            continue
        label = group(chess.Board(row['fen']))
        if label is None or len(buckets.get(label,[]))>=28:
            continue
        seen.update([prefix,game])
        buckets.setdefault(label,[]).append(dict(row,group=label))
    print({k:len(v) for k,v in buckets.items()})
    if len(buckets)!=8 or any(len(rows)!=28 for rows in buckets.values()):
        raise ValueError('Incomplete strata')
    return [buckets[k][i] for i in range(28) for k in sorted(buckets)]



if __name__=='__main__':
    from argparse import ArgumentParser
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path,help='Temporary pool of unscored candidates')
    args = parser.parse_args()
    pool = scan()
    args.cache.write_text(json.dumps(pool))
    print(len(pool), Counter(r['features'] for r in pool))
    rows=select(pool)
    (HERE/'positions.json').write_text(json.dumps(rows,separators=(',',':'))+'\n')
