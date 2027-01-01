"""Replay round 193 as White, verify the draw and search all earlier Crownforge turns."""
from pathlib import Path
import sys
import json
import chess.pgn
import chess.syzygy
from build import HERE,load,require,digest
from delay import search,check,configure

TAG='pawnfilter-external'
PGN='a7c15ecac6fd64e0a025e88d5570efbbbeef09c1796c13df0fddbe4bfdb407a2'
TABLES={'KRvKR.rtbw':'797081b5b3fbac20c4baa5453d68bdae1425b63895f5c9a5ac5c68ea63a97712',
        'KRPvKR.rtbw':'1100e6deaee14ca9a56b69441208462c02ef45b3f56daa3d75f687eb5cf12319'}
SHORT,LONG=160000,2400000


def source(path):
    require(digest(path)==PGN)
    with path.open() as f:
        games=[chess.pgn.read_game(f) for _ in range(24)]
        require(chess.pgn.read_game(f) is None)
    g,=[g for g in games if g.headers['Result']=='1/2-1/2']
    require(not g.errors and g.headers['Round']=='193' and g.headers['White'].startswith('gma-engine'))
    require(g.headers['Black'].startswith('Stockfish 19') and g.headers['OpeningPlies']=='16')
    return g


def ending(g,tables):
    for name,h in TABLES.items():
        require(digest(tables/name)==h)
    for line in (HERE.parent/'passers/syzygy.sha256').read_text().splitlines():
        h,name=line.split()
        require(digest(tables/name)==h)
    b=g.board()
    positions=[]
    with chess.syzygy.open_tablebase(str(tables)) as tb:
        for move in g.mainline_moves():
            require(not b.is_game_over() and not b.is_fifty_moves())
            san=b.san(move)
            b.push(move)
            if len(b.piece_map())<=5:
                result=tb.probe_wdl(b)*(1 if b.turn else -1)
                positions.append([b.ply(),san,b.halfmove_clock,result])
    require(b.ply()==292 and b.halfmove_clock==100 and b.is_fifty_moves())
    require(b.outcome(claim_draw=True).termination==chess.Termination.FIFTY_MOVES)
    require(positions[0][0]==181 and len(positions)==112)
    require(all(v[-1]==0 for v in positions[:-1]))
    # The terminal position would win on a fresh clock. Check for any way
    # to reset the clock, force mate or deny a claim on the next half move.
    require(positions[-1][-1]==2)
    replies=[]
    for m in list(b.legal_moves):
        require(not b.is_zeroing(m))
        san=b.san(m)
        b.push(m)
        require(not b.is_checkmate() and (b.is_fifty_moves() or b.is_stalemate()))
        replies.append(san)
        b.pop()
    return dict(final=b.fen(),tables=TABLES,white_wdl_fresh_clock=positions,
                hypothetical_white_moves=replies)


def positions(g):
    b=g.board()
    for m in g.mainline_moves():
        if len(b.piece_map())<=5:
            break
        if b.turn and b.ply()>=16:
            yield b.ply()+1,b.copy(),b.san(m)
        b.push(m)


def gap(r):
    return r['free']['score']-r['forced']['score']


def selected(rows):
    # Select top five free scores and top five estimated gaps.
    a=sorted(rows,key=lambda v:(-v['free']['score'],v['ply']))[:5]
    b=sorted(rows,key=lambda v:(-gap(v),v['ply']))[:5]
    return sorted({r['ply'] for r in a+b})


def run(g,tables,exe):
    require(digest(exe)==load(HERE/'lock.json')['engines'][2])
    turns=list(positions(g))
    end=ending(g,tables)
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=180) as sf:
        require(configure(sf,True)==load(HERE.parent/'rootcost/verified.json')['reference'])
        def probe(i,b,m,limit):
            free=search(sf,b,limit)
            forced=search(sf,b,limit,m) if free['choice']!=m else free
            return dict(ply=i,fen=b.fen(),played=m,free=free,forced=forced)
        report=[probe(*t,SHORT) for t in turns]
        high=selected(report)
        review=[probe(*t,LONG) for t in turns if t[0] in high]
    return dict(pgn=PGN,ref=digest(exe),ending=end,screen=report,review=review)


def audit(data,g,tables):
    require(data['pgn']==PGN and data['ref']==load(HERE/'lock.json')['engines'][2])
    require(data['ending']==ending(g,tables))
    turns=list(positions(g))
    require(len(turns)==83)
    high=selected(data['screen'])
    orders=[turns,[t for t in turns if t[0] in high]]
    for name,limit,wanted in zip(('screen','review'),(SHORT,LONG),orders,strict=True):
        for r,(i,b,m) in zip(data[name],wanted,strict=True):
            require((r['ply'],r['fen'],r['played'])==(i,b.fen(),m))
            for v in ('free','forced'):
                check(b,r[v],limit)
            require(r['forced']['choice']==m)
    return dict(screened=len(turns),screen_peak=max(v['free']['score'] for v in data['screen']),
                deep=[(r['ply']//2+1,r['played'],r['free']['choice'],r['free']['score'],
                       r['forced']['score']) for r in data['review']],
                legal_after_end=len(data['ending']['hypothetical_white_moves']))


if __name__=='__main__':
    tables=Path(sys.argv[1])
    g=source(Path(sys.argv[2])/(TAG+'.pgn'))
    if sys.argv[3]=='--ending':
        print(ending(g,tables)['final'])
    elif sys.argv[3]=='--audit':
        data=load(HERE/'round.json')
        print(json.dumps(audit(data,g,tables)))
    else:
        data=run(g,tables,Path(sys.argv[3]))
        audit(data,g,tables)
        print(json.dumps(data,separators=(',',':')))
