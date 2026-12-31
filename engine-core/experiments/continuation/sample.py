"""Cross-check separated-pawn exercises and test unassisted choices at 4,000 nodes."""
from collections import Counter
from contextlib import ExitStack
from hashlib import sha256
from heapq import nsmallest
import json
from pathlib import Path
import sys

import chess.engine
import chess.syzygy

from outcomes import ROOT,configure,digest,proof


def diagram(row):
    kind,layout,file,wk,bk,unit,src,dest,expected,n=row
    board=chess.Board(None)
    for square,piece in zip((file+(40 if layout in (1,3) else 32),file+(42 if layout in (2,3) else 34),
                             wk,bk,unit),'PPKk'+' nbr'[kind],strict=True):
        board.set_piece_at(square,chess.Piece.from_symbol(piece))
    key=chess.Move(src,dest)
    if not board.is_valid() or board.is_check() or board.legal_moves.count()!=n or not board.is_legal(key):
        raise ValueError('Bad position')
    return board,key,expected-2


def select(directory):
    groups,selected,shards=[],[],[]
    for kind in range(1,4):
        raw=(directory/f'{kind}.bin').read_bytes()
        inputs=[list(map(int,r.split())) for r in (directory/f'{kind}.log').read_text().splitlines()]
        tested=json.loads((directory/f'{kind}.recheck').read_text())
        if len(inputs)!=4 or len(tested)!=4:
            raise ValueError('Missing group')
        shards.append(dict(kind=kind,sha256=sha256(raw).hexdigest(),bytes=len(raw)))
        offset=0
        for i,(k,layout,legal,probed,wins,draws,conditional) in enumerate(inputs):
            if k!=kind or layout!=i or conditional or tested[i][:2]!=[wins,draws]:
                raise ValueError('Disagreement')
            sample={4:[],2:[]}
            for pos in range(offset,offset+10*(wins+draws),10):
                row=raw[pos:pos+10]
                if len(row)!=10 or row[:2]!=bytes([kind,i]):
                    raise ValueError('Corrupt row')
                sample[row[8]].append(row)
            if [len(sample[k]) for k in (4,2)]!=[wins,draws]:
                raise ValueError('Wrong classes')
            for cls in (4,2):
                selected.extend(nsmallest(64,sample[cls],key=lambda r:sha256(b'separated-01'+r).digest()))
            groups.append(dict(kind=kind,layout=layout,legal=legal,screened_moves=probed,only_win=wins,
                               only_draw=draws,checked_moves=tested[i][2]))
            offset+=10*(wins+draws)
        if offset!=len(raw):
            raise ValueError('Unparsed data')
    return groups,shards,selected


def check(directory,tables,baseline,combined):
    for line in (ROOT/'syzygy.sha256').read_text().splitlines():
        expected, file = line.split()
        if digest(tables/file)!=expected:
            raise ValueError(file)
    groups,shards,sample=select(directory)
    counts={2:Counter(),4:Counter()}
    signature=sha256()
    failed=[]
    moves=0
    with ExitStack() as context:
        tb=context.enter_context(chess.syzygy.open_tablebase(str(tables)))
        players=[context.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                 for p in (baseline,combined)]
        for p in players:
            configure(p)
        for i,row in enumerate(sample):
            b,key,goal=diagram(row)
            values={}
            for move in list(b.legal_moves):
                b.push(move)
                values[move.uci()]=-tb.probe_wdl(b)
                b.pop()
            if (tb.probe_wdl(b)!=goal or max(values.values())!=goal
                    or [m for m,v in values.items() if v==goal]!=[key.uci()]):
                raise ValueError(b.fen())
            moves+=len(values)
            answers=[proof(p,b,4000) for p in players]
            result=''.join({2:'W',0:'D',-2:'L'}[values[a['move']]] for a in answers)
            counts[row[8]][result]+=1
            signature.update(json.dumps([row.hex(),values,answers],sort_keys=True).encode())
            if result[0]!=result[1] or values[answers[0]['move']]!=goal:
                failed.append([i,row.hex(),result,*[a['move'] for a in answers]])
    total={k:sum(item[k] for item in groups) for k in ('legal','screened_moves','only_win','only_draw','checked_moves')}
    return dict(groups=groups,shards=shards,total=total,exercises=total['only_win']+total['only_draw'],
                sample=len(sample),sample_sha256=sha256(b''.join(sample)).hexdigest(),sample_moves=moves,
                engines=[digest(baseline),digest(combined)],nodes=4000,only_win=counts[4],only_draw=counts[2],
                signature=signature.hexdigest(),errors=failed)


if __name__=='__main__':
    print(json.dumps(check(*map(Path,sys.argv[1:])),indent=2))
