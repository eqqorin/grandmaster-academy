"""Cross-check both postgame records and count near-king opportunities."""
from pathlib import Path
import json
import chess.pgn

from match import HERE, PLAN, SCHEDULE
from paired import BOOK, ROOT, digest, load
from sample import opportunity
from verify import require


def report():
    prior = ROOT/'repetitions/series.json'
    series = load(HERE/'series.json')
    proof = load(HERE/'verified.json')
    actual = load(HERE/'matches.json')
    replay = load(HERE/'replay.json')
    control, trial, reference = load(HERE/'screen.json')['engines']
    require(series['prior'] == digest(prior) and series['plan'] == digest(HERE/'MATCH.md') == PLAN)
    require(series['current'] == digest(HERE/'matches.json') and proof['games'] == 16)
    require(proof['reference'] == series['reference'] == load(prior)['reference'])
    require(proof['sha256'] == reference)
    for k in ('games','wins','draws','losses'):
        require(load(prior)['archive'][k] + proof[k] == series['archive'][k] ==
                sum(b[k] for b in series['builds'].values()))
    result = {}
    for tag, start, pairs, nodes, ms in SCHEDULE:
        pgn = HERE/(tag+'.pgn')
        log = HERE/(tag+'.jsonl')
        m = actual[tag]
        a = replay[tag]
        require(m['complete'] and m['book'] == digest(BOOK) and
                m['offset'] == start and m['opening_pairs'] == pairs)
        require(m['nodes_per_move'] == nodes and m['requested_ms'] == ms)
        require(m['hashes'] == [trial, reference if ms else control])
        require(digest(log) == m['log_sha256'] and digest(pgn) == m['pgn_sha256'] == a['pgn'])
        require(a['totals'] == [m['losses'],m['draws'],m['wins']] and a['games'] == pairs*2)
        records = list(map(json.loads, log.read_text().splitlines()))[1:-1]
        require(len(records) == pairs)
        occurrences, turns, games = [], [0, 0], set()
        with pgn.open() as stream:
            for pair in records:
                for game in pair['games']:
                    g = chess.pgn.read_game(stream)
                    require(g is not None and not g.errors)
                    board = g.board()
                    for i, move in enumerate(g.mainline_moves(), 1):
                        if i > 16:
                            side = game['white'] ^ ((i-1) & 1)
                            turns[side] += 1
                            moves = opportunity(board)
                            if moves:
                                occurrences.append(dict(round=pair['index']+1, white=game['white'],
                                                        ply=i, side=side, choices=moves, played=board.san(move)))
                                games.add((pair['index'],game['white']))
                        board.push(move)
            require(chess.pgn.read_game(stream) is None and turns == m['turns'])
        result[tag] = dict(turns=turns, opportunities=len(occurrences),
                           trial_turns=sum(o['side'] == 0 for o in occurrences),
                           games=len(games), events=occurrences)
        if not ms:
            # Identical moves are stronger evidence of unchanged play than equal scores.
            branches = []
            for pair in records:
                first, other = sorted(pair['games'], key=lambda g: g['white'])
                a, b = first['moves'].split(), other['moves'].split()
                if a != b:
                    k = next((i for i, (u, v) in enumerate(zip(a,b)) if u != v), None)
                    require(k is not None)
                    child = chess.Board()
                    for move in pair['opening'].split() + a[:k]:
                        child.push_uci(move)
                    u, v = (a[k], b[k]) if k % 2 == 0 else (b[k], a[k])
                    branches.append(dict(round=pair['index']+1, ply=k+17, fen=child.fen(),
                                         trial=child.san(child.parse_uci(u)),
                                         control=child.san(child.parse_uci(v))))
            result[tag].update(identical=pairs-len(branches), first_differences=branches)
    extra = load(HERE/'differences.json')
    require(extra['reference'] == reference)
    require(extra['source'] == actual['approach-default']['log_sha256'])
    first_moves = result['approach-default']['first_differences']
    for item, comparison in zip(first_moves, extra['comparisons'], strict=True):
        require(all(item[k] == comparison[k] for k in item))
        require([opt['choice'] for opt in comparison['forced']] == [item['trial'], item['control']])
    review = load(HERE/'tactics.json')
    require(review['source'] == actual['approach-external']['pgn_sha256'])
    require(review['turns'] == result['approach-external']['turns'][0])
    opportunities = [x for g in review['records'] for x in g['turns']]
    return dict(archive=series['archive'], plies=sum(r['plies'] for r in replay.values()),
                mates_available=sum(bool(s['win']) for s in opportunities),
                avoidable=sum(bool(s['safe']) for s in opportunities),
                survival=sum(bool(s['tracked']) for g in review['records'] for s in g['escapes']),
                matches=result)


if __name__ == '__main__':
    print(json.dumps(report(), indent=2))
