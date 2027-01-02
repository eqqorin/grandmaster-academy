"""Post hoc timing check across full move logs. Series, games and turns differ."""
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def require(ok):
    if not ok:
        raise ValueError('Unexpected log or ledger')


def summarize():
    records = json.loads((HERE/'all-external.json').read_text())
    logs = {k+'.jsonl':v for k, v in records['logs']}
    files = {sha256(p.read_bytes()).hexdigest():p for p in HERE.parents[1].rglob('*.jsonl')
             if p.name in logs}
    counts = defaultdict(lambda: [0, 0, 0, 0])
    events = []
    games = 0
    for name, sha in logs.items():
        path = files[sha]
        require(path.name == name)
        manifest, *contents, end = map(json.loads, path.read_text().splitlines())
        require(end['complete'] and manifest['pairs'] == len(contents))
        threshold = 2 * manifest['ms']
        for i, pair in enumerate(contents):
            require(len(pair['games']) == 2 and pair['index'] == manifest['offset'] + i)
            for j, game in enumerate(pair['games']):
                games += 1
                first = (i == 0 and j == 0)
                for k, (nodes, depth) in enumerate(game['search']):
                    who = (k % 2) ^ game['white']
                    time = game['elapsed_ms'][who][k//2]
                    ply = len(pair['opening'].split()) + k + 1
                    require((nodes == 0) == (depth == 0))
                    if not nodes:
                        events.append([name, 2*i+j+1, ply, who, time])
                    for group in ('overall', 'first' if first else 'other', 'ply37' if ply == 37 else 'other_ply'):
                        row = counts[group + ('_ref' if who else '_trial')]
                        row[0] += 1
                        row[1] += time >= threshold
                        row[2] += not nodes
                        row[3] += not nodes and time >= threshold
    require(games == records['games_with_logs'])
    keys = ['moves','at_least_double','no_search','no_search_at_least_double']
    for i, tag in enumerate(['overall_trial','overall_ref']):
        require(counts[tag] == [records['timing'][i][k] for k in keys])
    require(len(events) == len(records['zero']))
    return dict(series=len(logs), games=games, columns=keys, breakdown=dict(counts),
                event_columns=['source','game_in_file','ply','engine_index','elapsed_ms'], events=events)


if __name__ == '__main__':
    print(json.dumps(summarize(), indent=2))
