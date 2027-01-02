"""Reconstruct quiet choice sets from previously frozen internal positions and replies."""
from pathlib import Path
import json,sys
from collections import Counter
from array import array
import chess.pgn
import numpy as np

HERE=Path(__file__).resolve().parent
Q=HERE.parent/'quietpairs'
BASE=HERE.parent/'firstpass'
BOOK=HERE.parent/'rookrace/development.pgn'
sys.path.insert(0,str(Q))
from examples import require,load,digest,group,key
from teacher import boards,data

WIDTH=1298
SCALE=96
BOUND=576
ROLES=['train','validation','test']


def fresh(groups,seen):
    require(digest(BOOK)==load(Q/'screen.json')['book'])
    require(load(Q/'series.json')['next_offset']==56)
    matches=[]
    with BOOK.open() as f:
        for i in range(256):
            game=chess.pgn.read_game(f)
            require(game and not game.errors)
            if not 56<=i<88:
                continue
            b=game.board()
            for m in game.mainline_moves():
                b.push(m)
                if b.ply()==8:
                    opening=group(b)
            require(b.ply()==16 and not b.is_game_over())
            matches.append((i,opening in groups,key(b) in seen))
        require(chess.pgn.read_game(f) is None)
    return dict(book=digest(BOOK),openings=len(matches),overlaps=[r for r in matches if any(r[1:])])


def features(b,m):
    us=b.turn
    src=m.from_square
    dst=m.to_square
    p=b.piece_type_at(src)-1
    a=src if us else src^56
    z=dst if us else dst^56
    at_src=b.attackers_mask(not us,src)
    at_dst=b.attackers_mask(not us,dst)
    flags=(int(bool(at_src)) | int(bool(at_dst))<<1 |
           int(bool(at_src&b.pawns))<<2 | int(bool(at_dst&b.pawns))<<3 |
           int(bool(b.attackers_mask(us,src)))<<4 |
           int(bool(b.attackers_mask(us,dst)&b.pawns))<<5)
    return (p,6+p*64+a,390+p*64+z,774+p*15+7+z//8-a//8,
            864+p*8+chess.square_distance(dst,b.king(not us)),912+p*64+flags,
            1296+int(b.is_castling(m)))


def code(m):
    return 64*m.from_square+m.to_square


def positions(old):
    rows,identity=data(old)
    expected=load(Q/'labels.json')
    labels=[None]*len(rows)
    for shard,sha in enumerate(expected['scores']):
        path=old/f'scores-{shard}.jsonl'
        require(digest(path)==sha)
        with path.open() as file:
            for index,line in enumerate(file):
                i,k,left,right=json.loads(line)
                require(i==6*index+shard and k==identity and labels[i] is None)
                labels[i]=[left,right]
    require(None not in labels)
    return rows,labels


def collect(old,work):
    rows,labels=positions(old)
    seen=set()
    groups={}
    used={}
    count=Counter()
    keep=Counter()
    choices=Counter()
    x=array('H')
    actions=array('H')
    records=work/'inputs.jsonl'
    with records.open('x') as dst:
        for i,(r,scores) in enumerate(zip(rows,labels,strict=True)):
            role,g=r[:2]
            require(role in ROLES and groups.setdefault(g,role)==role)
            seen.add(key(chess.Board(r[2])))
            for j,(b,(cp,token,n)) in enumerate(zip(boards(r),scores,strict=True)):
                seen.add(key(b))
                target=b.parse_uci(token)
                require(n>0 and b.is_legal(target))
                if cp is None or abs(cp)>800:
                    count['outside']+=1
                    continue
                if target.promotion or b.is_capture(target):
                    count['capture_or_promotion']+=1
                    continue
                quiet=sorted((m for m in b.legal_moves if not m.promotion and not b.is_capture(m)),key=code)
                if len(quiet)<2:
                    count['no_alternative']+=1
                    continue
                require(len(quiet)==len(set(map(code,quiet))) and target in quiet)
                require(used.setdefault(g,role)==role)
                keep[role]+=1
                choices[role]+=len(quiet)
                print(json.dumps([2*i+j,role,g,b.fen(),len(actions),len(quiet),quiet.index(target)],
                                 separators=(',',':')),file=dst)
                for m in quiet:
                    x.extend(features(b,m))
                    actions.append(code(m))
    require(len(seen)==3*len(rows) and sum(keep.values())+sum(count.values())==len(rows)*2)
    require(len(x)==7*len(actions) and max(x)<WIDTH)
    files=['inputs.jsonl','features.npy','moves.npy']
    np.save(work/files[1],np.array(x,dtype='<u2').reshape(-1,7))
    np.save(work/files[2],np.array(actions,dtype='<u2'))
    return dict(labels=digest(Q/'labels.json'),decisions=digest(old/'decisions.jsonl'),
                unique_children=2*len(rows),placements=len(seen),retained=keep,rejected=count,
                choices=choices,groups=Counter(used.values()),total=sum(keep.values()),
                total_moves=len(actions),overlap=fresh(groups,seen),width=WIDTH,
                files={name:digest(work/name) for name in files})


if __name__=='__main__':
    print(json.dumps(collect(*map(Path,sys.argv[1:])),indent=2))
