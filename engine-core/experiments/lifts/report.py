"""Verify the paired archive and count legal rook lifts before each turn."""
import json

import chess
import chess.pgn

from match import HERE, PLAN, SCHEDULE
from review_lifts import matches
from paired import BOOK, ROOT, digest, load


def require(ok):
    if not ok:
        raise ValueError("Inconsistent match evidence")


def rook_turn(board):
    us=board.turn
    relative=0 if us else 56
    their_king=board.king(not us)
    queens=[q for q in board.pieces(chess.QUEEN,us)
            if (q ^ relative)//8>=4 and chess.square_distance(q,their_king)<=2]
    rooks=board.pieces(chess.ROOK,us)
    if not queens or not rooks:
        return False,[]

    def aligned(r,occ):
        rank=(r ^ relative)//8
        if not 2<=rank<=5:
            return False
        for q in queens:
            if (q ^ relative)//8<=rank:
                continue
            pivot=(r&56)|(q&7)
            block=chess.between(r,pivot)|chess.between(pivot,q)
            if r!=pivot:
                block|=chess.BB_SQUARES[pivot]
            if not occ&block:
                return True
        return False

    options=[]
    for m in board.generate_legal_moves(from_mask=int(rooks)):
        if (m.from_square ^ relative)//8<2 and not board.is_capture(m):
            if aligned(m.to_square,board.occupied ^ chess.BB_SQUARES[m.from_square]):
                options.append(m.uci())
    return any(aligned(r,board.occupied) for r in rooks),sorted(options)


def inspect(tag, meta, replay):
    log,pgn = [HERE/(tag+'.'+ending) for ending in ('jsonl','pgn')]
    require(meta['log_sha256']==digest(log) and meta['pgn_sha256']==digest(pgn)==replay['pgn'])
    require(replay['totals']==[meta['losses'],meta['draws'],meta['wins']])
    pairs = list(map(json.loads,log.read_text().splitlines()))[1:-1]
    turns = [0,0]
    active = [0,0]
    offers = [0,0]
    lifts = [0,0]
    total = 0
    branches = []
    with pgn.open() as stream:
        for pair in pairs:
            for raw in pair['games']:
                g = chess.pgn.read_game(stream)
                require(g and not g.errors and int(g.headers['Round'])==pair['index']+1)
                board = g.board()
                for i,m in enumerate(g.mainline_moves()):
                    if i>=16:
                        side = raw['white'] ^ (i%2)
                        turns[side] += 1
                        aligned,options=rook_turn(board)
                        active[side]+=int(aligned)
                        offers[side]+=int(bool(options))
                        lifts[side]+=int(m.uci() in options)
                    board.push(m)
                    total += 1
                require(board.is_game_over() or board.is_repetition() or board.is_fifty_moves())
            if not meta['reference']:
                x,y = sorted(pair['games'],key=lambda game:game['white'])
                a,b = x['moves'].split(),y['moves'].split()
                if a==b:
                    continue
                i = next(j for j,(u,v) in enumerate(zip(a,b)) if u!=v)
                board = chess.Board()
                for m in pair['opening'].split()+a[:i]:
                    board.push_uci(m)
                trial,control = (a[i],b[i]) if i%2==0 else (b[i],a[i])
                branches.append(dict(round=pair['index']+1,ply=i+17,fen=board.fen(),
                                     trial=board.san(board.parse_uci(trial)),
                                     control=board.san(board.parse_uci(control)),
                                     points=x['score']+y['score']))
        require(chess.pgn.read_game(stream) is None)
    require(turns==meta['turns'] and total==replay['plies'])
    out = dict(plies=total,turns=turns,active=active,opportunities=offers,played=lifts)
    if not meta['reference']:
        out.update(identical=len(pairs)-len(branches),first_changes=branches)
    return out


def report():
    prior = ROOT/'shelter/series.json'
    current = load(HERE/'series.json')
    proof = load(HERE/'verified.json')
    actual = load(HERE/'matches.json')
    replay = load(HERE/'replay.json')
    c,t,r = load(HERE/'screen.json')['engines']
    require(PLAN==digest(HERE/'MATCH.md')==current['plan'] and current['prior']==digest(prior))
    require(current['current']==digest(HERE/'matches.json') and r==proof['sha256'])
    require(current['reference']==proof['reference']==actual['lift-external']['reference'])
    for k in ('games','wins','draws','losses'):
        require(load(prior)['archive'][k]+proof[k]==current['archive'][k]==
                sum(b[k] for b in current['builds'].values()))
    for row,board in matches():
        require(rook_turn(board)[1]==row['options'])
    out = {}
    for tag,start,pairs,nodes,ms in SCHEDULE:
        m = actual[tag]
        require(m['complete'] and m['book']==digest(BOOK) and m['offset']==start)
        require(m['opening_pairs']==pairs and replay[tag]['games']==pairs*2)
        require(m['nodes_per_move']==nodes and m['requested_ms']==ms and m['hashes']==[t,r if ms else c])
        require(sum(m['pair_histogram'])==pairs and not any(m['zero_nodes']+m['zero_depth']))
        if not ms:
            require(current['internal']==m['pair_histogram'])
        out[tag] = inspect(tag,m,replay[tag])
    audit = load(HERE/'tactics.json')
    require(audit['source']==actual['lift-external']['pgn_sha256'])
    require(audit['turns']==out['lift-external']['turns'][0])
    options = [t for row in audit['records'] for t in row['turns']]
    return dict(archive=current['archive'],plies=sum(v['plies'] for v in out.values()),
                short_mates=sum(bool(t['win']) for t in options),
                avoidable=sum(bool(t['safe']) for t in options),
                delay=sum(bool(s['tracked']) for row in audit['records'] for s in row['escapes']),
                matches=out)


if __name__=='__main__':
    print(json.dumps(report(),indent=2))
