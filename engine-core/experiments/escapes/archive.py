"""Replay the 28 archived external match files and summarize authenticated move logs."""
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median

import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'scripts'))
from verify_reference import check_match
from gauntlet import BOOK, digest, configure
from keys import require, load

# Freeze the inputs so later studies cannot change this result.
MATCHES = [
    ('approach/matches.json', 'approach-external'),
    ('center/matches.json', 'centralrisk-external'),
    ('continuation/combined/matches.json', 'both-external'),
    ('continuation/matches.json', 'context-external'),
    ('continuation/second/matches.json', 'return-external'),
    ('coordination/matches.json', 'coord-external'),
    ('coordination/matches.json', 'proof-external'),
    ('coordination/matches.json', 'shorter-external'),
    ('escapes/matches.json', 'escape-external'),
    ('expansion/matches.json', 'pressure-external'),
    ('expansion/matches.json', 'trend-external'),
    ('expansion/matches.json', 'expanded-external'),
    ('forks/matches.json', 'pawnroot-external'),
    ('forks/matches.json', 'frontier-external'),
    ('forks/matches.json', 'ordering-external'),
    ('incursion/matches.json', 'incursion-external'),
    ('lifts/matches.json', 'lift-external'),
    ('passers/matches.json', 'passers-external'),
    ('perspectives/matches.json', 'correct-external'),
    ('perspectives/matches.json', 'dual-external'),
    ('perspectives/matches.json', 'mono-external'),
    ('quiescence/matches.json', 'horizon-external'),
    ('races/matches.json', 'race-external'),
    ('repetitions/matches.json', 'visit-external'),
    ('scouts/matches.json', 'scout-external'),
    ('shelter/matches.json', 'shelter-external'),
    ('threats/matches.json', 'protected-external'),
    ('forks/longer.json', 'quick-long'),
]


def check_log(path, record, stream, events):
    require(digest(path) == record['log_sha256'])
    rows = list(map(json.loads, path.read_text().splitlines()))
    ms = record['requested_ms']
    require(rows[0]['ms'] == ms and rows[0]['engine_sha256'] == record['hashes'])
    require(len(rows) == 2 + record['opening_pairs'])
    zeros = [0, 0]
    counts = [0, 0]
    with path.with_suffix('.pgn').open() as reader:
        for i, pair in enumerate(rows[1:-1], record['offset']):
            require(pair['index'] == i and len(pair['games']) == 2)
            for game in pair['games']:
                pgn = chess.pgn.read_game(reader)
                require(pgn and not pgn.errors and int(pgn.headers['Round']) == i + 1)
                moves = list(pgn.mainline_moves())
                require([m.uci() for m in moves] == (pair['opening']+' '+game['moves']).split())
                b = pgn.board()
                size = len(pair['opening'].split())
                for m in moves[:size]:
                    b.push(m)
                offset = [0, 0]
                for j, (m, data) in enumerate(zip(moves[size:], game['search'], strict=True)):
                    nodes, depth = data
                    who = (j % 2) ^ game['white']
                    elapsed = game['elapsed_ms'][who][offset[who]]
                    counts[who] += 1
                    offset[who] += 1
                    require(elapsed >= 0 and nodes >= 0 and depth >= 0)
                    stream[who].append((ms, elapsed, nodes, depth))
                    if not nodes or not depth:
                        require(nodes == depth == 0)
                        zeros[who] += 1
                        events.append(dict(log=path.name, round=i+1, ply=b.ply()+1,
                                           fen=b.fen(), played=b.san(m), side=who,
                                           elapsed_ms=elapsed, budget_ms=ms))
                    b.push(m)
                require(offset == list(map(len, game['elapsed_ms'])))
    require(counts == record['turns'])
    require(zeros == record['zero_nodes'] == record['zero_depth'])


def timings(turns):
    slow = [r for r in turns if r[1] >= 2*r[0]]
    return dict(moves=len(turns), budgets=dict(Counter(r[0] for r in turns)),
                median_ms=median(r[1] for r in turns), at_least_double=len(slow),
                no_search=sum(r[2] == 0 for r in turns),
                no_search_at_least_double=sum(r[2] == 0 for r in slow))


def recount(ref):
    series = load(HERE/'series.json')
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve())) as sf:
        require(configure(sf, True) == series['reference'] and digest(ref) in series['builds'])
    books = {digest(b): b for b in [BOOK, *HERE.parent.rglob('development.pgn')]}
    skip = {m['sha256'] for m in load(HERE.parent/'continuation/legacy.json')['matches']}
    seen, openings, games = set(), set(), set()
    builds = defaultdict(Counter)
    draws, proof, logs, events = [], [], [], []
    stream = [[], []]
    hist = Counter()
    logged = 0
    for name, tag in MATCHES:
        p = HERE.parent/name
        r = load(p)[tag]
        sha = r['hashes'][1]
        require(sha in series['builds'])
        f = p.with_name(tag+'.pgn')
        report = check_match(f, r, books[r['book']], sha, series['reference'])
        h = digest(f)
        require(h not in seen and h not in skip)
        seen.add(h)
        proof.append(report)
        if r.get('log_sha256'):
            check_log(f.with_suffix('.jsonl'), r, stream, events)
            logs.append([tag, r['log_sha256']])
            logged += 2*report['pairs']
        totals = builds[sha]
        totals['games'] += 2*report['pairs']
        totals['wins'] += len(report['wins'])
        totals['draws'] += report['draws']
        totals['losses'] += report['losses']
        hist[r['requested_ms']] += 2*report['pairs']
        with f.open() as reader:
            for i in range(2*report['pairs']):
                g = chess.pgn.read_game(reader)
                line = tuple(m.uci() for m in g.mainline_moves())
                if i % 2 == 0:
                    b = chess.Board()
                    for mv in line[:16]:
                        b.push_uci(mv)
                    key = tuple(b.fen().split()[:4])
                    require(key not in openings)
                    openings.add(key)
                require(line not in games)
                games.add(line)
                if g.headers['Result'] == '1/2-1/2':
                    draws.append([tag, g.headers['Round'], g.headers['Termination'], len(line)])
    require(dict(builds) == series['builds'])
    require(all(sum(v[k] for v in builds.values()) == n for k, n in series['archive'].items()))
    require(2*len(openings) == len(games) == series['archive']['games'])
    return dict(games=series['archive'], openings=len(openings), times=hist, builds=builds,
                draws=draws, games_with_logs=logged, timing=[timings(t) for t in stream],
                zero=events, logs=logs, reports=proof)


if __name__ == '__main__':
    print(json.dumps(recount(Path(sys.argv[1])), indent=2))
