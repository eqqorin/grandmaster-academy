"""Select balanced two-pawn tests independently from a local tablebase."""
import random,sys,json
import chess,chess.syzygy
rng=random.Random(931604)
seen=set()
cases={}
bins=[0]*4
with chess.syzygy.open_tablebase(sys.argv[1]) as tb:
    while min(bins)<256:
        group=bins.index(min(bins))
        defending=bool(group%2)
        dark=bool(group//2)
        p,q=sorted(rng.sample(range(8,56),2))
        a,b=rng.sample(range(64),2)
        if len({p,q,a,b})!=4: continue
        key=min((tuple(sorted([p^m,q^m])),a^m,b^m,defending) for m in [0,7])
        if key in seen: continue
        board=chess.Board.empty()
        board.turn=dark==defending
        for sq,piece,color in [(a,6,not dark),(b,6,dark),(p,1,not dark),(q,1,not dark)]:
            board.set_piece_at(sq^(56 if dark else 0),chess.Piece(piece,color))
        if not board.is_valid() or board.legal_moves.count()<3:continue
        if tb.probe_wdl(board)!=(0 if defending else 2):continue
        good=[]
        for move in board.legal_moves:
            board.push(move)
            result=-tb.probe_wdl(board)
            board.pop()
            if result>=0 and (defending or result==2):good.append(move.uci())
            if len(good)>1:break
        if len(good)==1:
            cases[board.fen()]=[group,good[0]]
            seen.add(key)
            bins[group]+=1
print(json.dumps(cases,indent=1))
