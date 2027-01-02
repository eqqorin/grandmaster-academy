"""Reconcile independent streams, freeze the sample and check it with python-chess."""
from collections import Counter, defaultdict
from hashlib import sha256
import heapq
import json
from pathlib import Path
import sys
import chess
import chess.syzygy

HERE=Path(__file__).resolve().parent
NAMES=('king','capture','quiet')


def require(test):
    if not test:
        raise ValueError("Bad puzzle, selection or table")


def load(path):
    return json.loads(path.read_text())


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def group(row):
    k,a,b,w,bk,x,start,end,v,n=row
    return f'{" nbr"[k]}-{v}-{NAMES[0 if start==bk else 1 if end in (a,b) else 2]}'


def diagram(row):
    k,a,b,w,bk,x,start,end,v,n=row
    require(1<=k<=3 and 8<=a<48 and 8<=b<48 and a%8<b%8 and min(a,b)<32)
    board=chess.Board(None)
    for sq,p in zip((a,b,w,bk,x),'PPKk'+' nbr'[k],strict=True):
        board.set_piece_at(sq,chess.Piece.from_symbol(p))
    board.turn=chess.BLACK
    move=chess.Move(start,end)
    require(len(board.piece_map())==5 and board.is_valid() and not board.is_check())
    require(board.is_attacked_by(chess.WHITE,x) and board.is_legal(move))
    require(board.legal_moves.count()==n and n>=3 and v in (2,4))
    return board,move,v-2


def analyze(directory):
    groups,streams=[],[]
    keep=defaultdict(list)
    counts=Counter()
    for kind in range(1,4):
        raw=(directory/f'{kind}.bin').read_bytes()
        lines=(directory/f'{kind}.log').read_text().splitlines()
        second=load(directory/f'{kind}.recheck')
        require(len(lines)==len(second)==5)
        streams.append(dict(piece=kind,size=len(raw),sha256=sha256(raw).hexdigest()))
        pos=0
        last=b''
        for ix,(line,verified) in enumerate(zip(lines,second,strict=True)):
            k,rank,legal,scored,wins,draws,rejected=map(int,line.split())
            require(k==kind and rank==ix+1 and verified[:2]==[wins,draws])
            w=d=m=0
            for _ in range(wins+draws):
                r=raw[pos:pos+10]
                pos+=10
                require(len(r)==10 and r[0]==kind and r[1]//8==rank and last<r[:6])
                last=r[:6]
                w+=r[8]==4
                d+=r[8]==2
                m+=r[9]
                key=group(r)
                counts[key]+=1
                target=keep[key]
                # Retain the smallest 128 digests in each class.
                item=(-int.from_bytes(sha256(b'escape-01'+r).digest(),'big'),r)
                if len(target)<128:
                    heapq.heappush(target,item)
                elif item>target[0]:
                    heapq.heapreplace(target,item)
            require([w,d,m]==verified)
            groups.append(dict(piece=k,left_rank=rank+1,eligible=legal,screened_moves=scored,
                               only_win=w,only_draw=d,checked_moves=m,conditional=rejected))
        require(pos==len(raw))
    sample=[r for k in sorted(keep) for _,r in sorted(keep[k],reverse=True)]
    total={k:sum(v[k] for v in groups) for k in ('eligible','screened_moves','only_win','only_draw','checked_moves','conditional')}
    require(sum(counts.values())==total['only_win']+total['only_draw'])
    require(len(sample)==sum(min(128,n) for n in counts.values())==len(set(sample)))
    return dict(groups=groups,streams=streams,total=total,classes=dict(sorted(counts.items())),
                exercises=sum(counts.values()),sample=len(sample),
                sample_sha256=sha256(b''.join(sample)).hexdigest()),sample


def verify(sample,folder):
    for line in (HERE.parent/'passers/syzygy.sha256').read_text().splitlines():
        sha,name=line.split()
        require(digest(folder/name)==sha)
    moves=0
    signature=sha256()
    with chess.syzygy.open_tablebase(str(folder)) as tb:
        for row in sample:
            b,key,goal=diagram(row)
            require(tb.probe_wdl(b)==goal)
            scores={}
            for m in list(b.legal_moves):
                b.push(m)
                scores[m.uci()]=-tb.probe_wdl(b)
                b.pop()
            require(set(scores.values())<={2,0,-2} and max(scores.values())==goal)
            require([m for m,v in scores.items() if v==goal]==[key.uci()])
            signature.update(json.dumps([row.hex(),scores],sort_keys=True).encode())
            moves+=len(scores)
    return dict(sample_moves=moves,sample_scores_sha256=signature.hexdigest())


if __name__=='__main__':
    meta,sample=analyze(Path(sys.argv[1]))
    meta.update(verify(sample,Path(sys.argv[2])))
    meta['prior']=load(HERE.parent/'lifts/check.json')['exercises']
    meta['cumulative']=meta['prior']+meta['exercises']
    meta['keys']=[r.hex() for r in sample]
    print(json.dumps(meta,indent=2))
