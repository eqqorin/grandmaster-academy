"""Search independently, then check selected moves against tablebase results."""
from collections import Counter
from contextlib import ExitStack
from hashlib import sha256
import json
from pathlib import Path
from random import Random
import sys

import chess.engine
import chess.syzygy

ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'passers'))
from score import configure, digest, proof


def fresh(directory):
    files=directory/'syzygy'
    checks=(ROOT.parent/'passers/syzygy.sha256').read_text().splitlines()
    for line in checks:
        expected,file=line.split()
        if not (files/file).is_file() or digest(files/file)!=expected:
            print('Extra sample unavailable. Missing verified table',file,file=sys.stderr)
            return []
    rows=[]
    seen=set()
    rng=Random(959118)
    with chess.syzygy.open_tablebase(str(files)) as tb:
        for kind,goal in [('n',4),('b',4),('r',4),('r',2)]:
            found=0
            for attempt in range(200000):
                file=rng.randrange(5)
                a,b=file+32+8*rng.randrange(2),file+35+8*rng.randrange(2)
                wk,bk,u=rng.sample(range(64),3)
                if len({a,b,wk,bk,u})!=5:
                    continue
                board=chess.Board(None)
                for sq,symbol in zip([a,b,wk,bk,u],'PPKk'+kind,strict=True):
                    board.set_piece_at(sq,chess.Piece.from_symbol(symbol))
                if not board.is_valid() or board.is_check() or board.board_fen() in seen:
                    continue
                if tb.probe_wdl(board)+2!=goal or board.legal_moves.count()<3:
                    continue
                choices={}
                for m in list(board.legal_moves):
                    board.push(m)
                    choices[m.uci()]=2-tb.probe_wdl(board)
                    board.pop()
                if max(choices.values())!=goal:
                    raise ValueError('Inconsistent WDL results')
                if any(v in (1,3) for v in choices.values()) or list(choices.values()).count(goal)!=1:
                    continue
                seen.add(board.board_fen())
                rows.append(dict(fen=board.fen(),wdl=choices))
                found+=1
                if found==256:
                    break
            if found!=256:
                raise ValueError('Incomplete selection')
    return rows


def run(directory):
    builds=[directory/f'{tag}-uci' for tag in ('clean','trial')]
    old=json.loads((ROOT.parent/'passers/exceptions.json').read_text())['examples']
    if len(old)!=50 or len({r['fen'] for r in old})!=50:
        raise ValueError('Archived positions changed')
    sample=fresh(directory)
    evaluations=[]
    with ExitStack() as stack:
        players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                 for p in builds]
        for p in players:
            configure(p)
        for name,rows in [('archive',old),('fresh',sample)]:
            if not rows:
                continue
            for n in (4000,32000):
                counts={2:Counter(),4:Counter()}
                misses=[]
                signature=sha256()
                for i,item in enumerate(rows):
                    b=chess.Board(item['fen'])
                    labels=item['wdl']
                    if not b.is_valid() or {m.uci() for m in b.legal_moves}!=set(labels):
                        raise ValueError('Legal move mismatch')
                    goal=max(labels.values())
                    result=[proof(p,b,n) for p in players]
                    moves=[r['move'] for r in result]
                    pair=''.join('Y' if labels[m]==goal else 'N' for m in moves)
                    counts[goal][pair]+=1
                    signature.update(json.dumps([b.fen(),labels,result],sort_keys=True).encode())
                    if pair!='YY':
                        misses.append([i,pair,*moves])
                print(name,n,counts,file=sys.stderr,flush=True)
                evaluations.append(dict(source=name,budget=n,positions=len(rows),win=counts[4],
                                        draw=counts[2],signature=signature.hexdigest(),misses=misses))
    return dict(engines=list(map(digest,builds)),fresh=len(sample),seed=959118,
                sample=sha256(json.dumps(sample,sort_keys=True).encode()).hexdigest(),tests=evaluations)


if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1])),indent=2))
