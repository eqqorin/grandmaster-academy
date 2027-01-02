"""Verify the paired archive and count the central pawn shelter signal before each turn."""
import json

import chess
import chess.pgn

from match import HERE, PLAN, SCHEDULE
from verify import check
from paired import BOOK, ROOT, digest, load


def require(ok):
    if not ok:
        raise ValueError("Inconsistent match evidence")


def exposure(board, side):
    """Return added shelter holes and storm units. No claim about the search tree."""
    sq = board.king(side)
    row = chess.square_rank(sq)
    col = chess.square_file(sq)
    if ((row if side else 7 - row) > 1 or col not in (3,4)
            or not board.pieces(chess.QUEEN,not side) or not board.pieces(chess.ROOK,not side)):
        return 0,0
    holes = storm = 0
    step = 8 if side else -8
    friends = board.pieces(chess.PAWN,side)
    enemies = board.pieces(chess.PAWN,not side)
    for file_delta in (-1,0,1):
        first = sq + file_delta + step
        if first not in friends:
            holes += 1 + int(first+step not in friends)
        for distance in range(3):
            if first+distance*step in enemies:
                storm += 3-distance
    return holes,storm


def inspect(tag, meta, replay):
    log,pgn = [HERE/(tag+'.'+ending) for ending in ('jsonl','pgn')]
    require(meta['log_sha256']==digest(log) and meta['pgn_sha256']==digest(pgn)==replay['pgn'])
    require(replay['totals']==[meta['losses'],meta['draws'],meta['wins']])
    pairs = list(map(json.loads,log.read_text().splitlines()))[1:-1]
    turns = [0,0]
    exposed = [0,0]
    castled = [0,0]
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
                        exposed[side] += int(any(exposure(board,board.turn)))
                        castled[side] += int(board.is_castling(m))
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
    out = dict(plies=total,turns=turns,own_central_exposure=exposed,castled_after_opening=castled)
    if not meta['reference']:
        out.update(identical=len(pairs)-len(branches),first_changes=branches)
    return out


def report():
    prior = ROOT/'approach/series.json'
    current = load(HERE/'series.json')
    proof = load(HERE/'verified.json')
    actual = load(HERE/'matches.json')
    replay = load(HERE/'replay.json')
    c,t,r = load(HERE/'screen.json')['engines']
    require(PLAN==digest(HERE/'MATCH.md')==current['plan'] and current['prior']==digest(prior))
    require(current['current']==digest(HERE/'matches.json') and r==proof['sha256'])
    require(current['reference']==proof['reference']==actual['shelter-external']['reference'])
    for k in ('games','wins','draws','losses'):
        require(load(prior)['archive'][k]+proof[k]==current['archive'][k]==
                sum(b[k] for b in current['builds'].values()))
    expected = {}
    for budget in (10000,20000):
        for case in load(HERE/f'retest-{budget}.json')['changes']:
            key = (case['id'],case['fen'],case['answer'],*case['chosen'])
            expected.setdefault(key,[]).append(budget)
    costs = load(HERE/'costs.json')
    require(costs['reference']==r)
    for row in costs['cases']:
        a,b = row['control'],row['trial']
        key = (row['id'],row['fen'],row['answer'],a['choice'],b['choice'])
        require(expected.pop(key)==row['budgets'])
        require(row['gap']==b['score']-a['score'])
        for line in (a,b):
            check(chess.Board(row['fen']),line,240000)
    require(not expected)
    sacrifice, = [row for row in costs['cases'] if row['id']=='06O8q']
    for name,exe,passed in [('baseline',c,True),('regression',t,False)]:
        probe = load(HERE/f'{name}.json')
        require(probe['id']==sacrifice['id'] and probe['engine']==exe and
                probe['answer']==sacrifice['answer'] and probe['passed']==passed)
        for line,i in zip(probe['attempts'],range(8),strict=True):
            check(chess.Board(sacrifice['fen']),line,10000 << i)
        require(all(l['choice']==probe['answer'] for l in probe['attempts'][:2])==passed)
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
    require(audit['source']==actual['shelter-external']['pgn_sha256'])
    require(audit['turns']==out['shelter-external']['turns'][0])
    options = [t for row in audit['records'] for t in row['turns']]
    return dict(archive=current['archive'],plies=sum(v['plies'] for v in out.values()),
                short_mates=sum(bool(t['win']) for t in options),
                avoidable=sum(bool(t['safe']) for t in options),
                delay=sum(bool(s['tracked']) for row in audit['records'] for s in row['escapes']),
                matches=out)


if __name__=='__main__':
    print(json.dumps(report(),indent=2))
