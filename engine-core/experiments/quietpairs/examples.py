"""Offline quiet pairs drawn only from the immutable internal match archive."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import re
import struct
import sys
import chess.pgn

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
OLD=ROOT/'firstpass'
MANIFEST=ROOT/'pawnnet/inputs.json'


def require(ok):
    if not ok:
        raise ValueError('Study data or invariant changed')


def digest(p):
    return sha256(p.read_bytes()).hexdigest()


def load(p):
    return json.loads(p.read_text())


def hashed(text):
    return sha256(text.encode()).hexdigest()


def group(board):
    return hashed(' '.join(board.fen().split()[:4]))


def key(b):
    # Occupation by type plus white mask fully identifies placement.
    x=(b.pawns,b.knights,b.bishops,b.rooks,b.queens,b.kings,b.occupied_co[chess.WHITE])
    y=tuple(chess.flip_vertical(v) for v in (*x[:6],b.occupied_co[chess.BLACK]))
    return struct.pack('>7Q',*min(x,y,tuple(map(chess.flip_horizontal,x)),tuple(map(chess.flip_horizontal,y))))


def previous():
    book=OLD/'firstpass-external.pgn'
    require(digest(book)==load(OLD/'matches.json')['firstpass-external']['pgn_sha256'])
    groups=set()
    keys=set()
    with book.open() as f:
        for _ in range(24):
            g=chess.pgn.read_game(f)
            require(g and not g.errors)
            b=g.board()
            for i,m in enumerate(g.mainline_moves(),1):
                b.push(m)
                if i==8:
                    groups.add(group(b))
                if 16<=i<=21:
                    keys.add(key(b))
        require(chess.pgn.read_game(f) is None)
    return groups,keys


def quiet(b,m):
    return not (m.promotion or b.is_capture(m) or b.is_castling(m) or b.gives_check(m))


def parse(game):
    h=game.headers
    require(not game.errors and h['Event']=='Crownforge research' and 'FEN' not in h)
    require(h['OpeningPlies']=='16' and all(re.fullmatch(
        r'gma-engine-v1\.1-smp-tb \([0-9a-f]{12}\)',h[s]) for s in ('White','Black')))
    b=game.board()
    pool=[]
    for i,m in enumerate(game.mainline_moves(),1):
        require(b.is_legal(m))
        if 17<=i<=80 and b.pawns.bit_count()>=6 and not b.is_check() and quiet(b,m):
            phase=(b.knights|b.bishops).bit_count()+2*b.rooks.bit_count()+4*b.queens.bit_count()
            if phase>=6:
                fen=b.fen()
                pool.append((hashed('pick '+fen),fen,m))
        b.push(m)
        if i==8:
            opening=group(b)
    require(h['Result']!='*' and b.result(claim_draw=True)==h['Result'])
    return tuple(b.move_stack),opening,sorted(pool)


def select(fen,move,seen):
    b=chess.Board(fen)
    origin=key(b)
    if origin in seen:
        return
    b.push(move)
    played=key(b)
    b.pop()
    if played in seen or played==origin:
        return
    options=sorted((m for m in b.legal_moves if m!=move and not b.is_capture(m) and not m.promotion),
                   key=lambda m:hashed('reply '+fen+' '+m.uci()))
    for alt in options:
        if not quiet(b,alt):
            continue
        b.push(alt)
        other=key(b)
        b.pop()
        if other in seen or other in (origin,played):
            continue
        seen.update((origin,played,other))
        return alt


def collect(work):
    require(digest(MANIFEST)=='769df43d6e83347de8306a73140d90c587af6299d2a1441887392a3a651a16b4')
    skip,seen=previous()
    initial=len(seen)
    games=set()
    groups={}
    count=Counter()
    splits=Counter()
    path=work/'decisions.jsonl'
    with path.open('x') as out:
        for name,checksum in load(MANIFEST).items():
            source=ROOT/name
            require(digest(source)==checksum)
            with source.open() as f:
                while game:=chess.pgn.read_game(f):
                    line,g,pool=parse(game)
                    count['games']+=1
                    if line in games:
                        continue
                    games.add(line)
                    if g in skip:
                        count['excluded']+=1
                        continue
                    split={0:'test',1:'validation'}.get(int(g,16)%10,'train')
                    n=0
                    for _,fen,move in pool:
                        alt=select(fen,move,seen)
                        if not alt:
                            continue
                        n+=1
                        groups[g]=split
                        splits[split]+=1
                        print(json.dumps([split,g,fen,move.uci(),alt.uci()]),file=out)
                        if n==32:
                            break
            print(name,count['games'],sum(splits.values()),file=sys.stderr,flush=True)
    require(count['games']==1904 and len(games)==1729 and len(splits)==3)
    require(len(seen)-initial==3*sum(splits.values()))
    return dict(manifest=digest(MANIFEST),files=len(load(MANIFEST)),read=count['games'],
                unique=len(games),excluded=count['excluded'],excluded_groups=len(skip),
                decisions=sum(splits.values()),distinct_children=2*sum(splits.values()),
                splits=splits,groups=Counter(groups.values()),sha256=digest(path))


if __name__=='__main__':
    print(json.dumps(collect(Path(sys.argv[1])),indent=2))
