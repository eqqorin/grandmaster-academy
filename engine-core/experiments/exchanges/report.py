"""Reconcile answers with legal moves. Keep scores and move choices separate."""
import json,sys,hashlib
from pathlib import Path
import chess
from verify import here, hashes, require

def read(key):
    return json.loads((here/(key+'.json')).read_text())

def changes(first,rows):
    positions=read('cases')
    require(len(positions)==1536 and len(first)==len(rows)==3)
    report=[]
    for a,b,depth in zip(first,rows,[1,4,8]):
        require(a['depth']==b['depth']==depth)
        gained,lost=[],[]
        require(len(a['moves'])==len(b['moves'])==len(positions))
        for i,(fen,group,wdl,only) in enumerate(positions):
            before,after=[r['moves'][i] for r in (a,b)]
            board=chess.Board(fen)
            require(board.is_valid() and board.legal_moves.count()>=3)
            for uci in [before,after,only]:
                require(board.is_legal(chess.Move.from_uci(uci)))
            if (before==only)!=(after==only):
                (gained if after==only else lost).append(dict(id=i,fen=fen,group=group,wdl=wdl,
                        only=only,before=before,after=after,scores=[a['scores'][i],b['scores'][i]]))
        for r in (a,b):
            require(r['correct']==sum(r['moves'][i]==item[-1] for i,item in enumerate(positions)))
        require(a['correct']+len(gained)-len(lost)==b['correct'])
        report.append(dict(depth=depth,before=a['correct'],after=b['correct'],gained=gained,lost=lost,
                           nodes_before=a['nodes'],nodes_after=b['nodes']))
    return report

if __name__=='__main__':
    wide=changes(read('before'),read('wide'))
    direct=changes(read('before'),read('direct'))
    labels=read('captures')
    require(len(labels)==4096 and len(set(t[0] for t in labels))==4096)
    for fen,take,count,wdl in labels:
        b=chess.Board(fen)
        require(b.is_valid() and b.is_capture(b.parse_uci(take)))
        b.push_uci(take)
        require(b.occupied.bit_count()==2+count and b.pawns.bit_count()==count)
        require(not b.halfmove_clock and not b.is_game_over() and wdl in (0,2))
    scores={}
    for variant in ['old','new']:
        entries=read(variant+'-scores')
        require(all(r['counts']==[[1024]*2]*2 for r in entries))
        scores[variant]=[sum(map(sum,r['found'])) for r in entries]
    require(scores['new']==[4096,4096])
    print(json.dumps(dict(wide=wide,direct=direct,scores=scores),indent=2))
