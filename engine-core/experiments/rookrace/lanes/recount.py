"""Recount all recorded Stockfish development pairs using the new ledger."""
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'escapes'))
import archive


def check(ref):
    # Use the frozen 28 original series and append each new series once.
    old_here, old_load, old_games = archive.HERE, archive.load, archive.MATCHES
    sources = [('dispatch', 'dispatch'), ('levers', 'levers'), ('levers/storm', 'storm'),
               ('pawnnet', 'pawnnet'), ('rookrace', 'rookrace'), ('rookrace/lanes', 'lanes')]
    archive.MATCHES = [*old_games, *((d+'/matches.json', tag+'-external') for d, tag in sources)]
    # The recount helper expects a top-level study. Keep its root for looking
    # up prior PGNs and books and give it the nested study's totals.
    archive.HERE = HERE.parent
    archive.load = lambda p: old_load(HERE/'series.json' if p == HERE.parent/'series.json' else p)
    try:
        result = archive.recount(ref)
    finally:
        archive.HERE, archive.load, archive.MATCHES = old_here, old_load, old_games
    prior = archive.load(HERE.parent / 'all-external.json')
    archive.require(result['reports'][:-1] == prior['reports'])
    archive.require(result['logs'][:-1] == prior['logs'])
    archive.require(result['reports'][-1] == archive.load(HERE/'verified.json')['matches'][0])
    ledger = archive.load(HERE / 'cumulative.json')
    archive.require(result['games'] == ledger['games'] and result['openings'] == ledger['paired_openings'])
    archive.require(result['games_with_logs'] == ledger['logged_games'] and result['zero'] == ledger['zero'])
    for a, b in zip(ledger['logged'], result['timing'], strict=True):
        archive.require(all(a[k] == b[k] for k in a))
    return result


if __name__ == '__main__':
    print(json.dumps(check(Path(sys.argv[1])), indent=2))
