"""Recount the frozen series from the original games, including both colors."""
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'escapes'))
import archive


def recount(ref):
    archive.HERE = HERE
    previous = archive.MATCHES
    additions = [('dispatch', 'dispatch'), ('levers', 'levers'), ('levers/storm', 'storm'),
                 ('pawnnet', 'pawnnet'), ('rookrace', 'rookrace'),
                 ('rookrace/lanes', 'lanes'), ('firstpass', 'firstpass'), ('quietpairs', 'quietpairs'),
                 ('priority', 'priority'), ('raids', 'raids'), ('leaves', 'leaves'), ('rootcost', 'rootcost'),
                 ('pawnfilter','pawnfilter'), ('rookhold','rookhold'), ('rookwins','rookwins'), ('pressure','pressure'),('invasion','invasion'),('rim','rim'),('lantern','lantern'),('caporder','caporder')]
    archive.MATCHES = [*previous, *((path+'/matches.json', tag+'-external') for path, tag in additions)]
    try:
        result = archive.recount(ref)
        verified = {m['pgn_sha256'] for m in result['reports']}
        archive.require(len(verified) == len(archive.MATCHES) == 48)
    finally:
        archive.MATCHES = previous
        archive.HERE = Path(archive.__file__).resolve().parent
    prior = archive.load(HERE.parent/'lantern/all-external.json')
    archive.require(result['reports'][:-1]==prior['reports'] and result['logs'][:-1]==prior['logs'])
    archive.require(result['reports'][-1]==archive.load(HERE/'verified.json')['matches'][0])
    ledger = archive.load(HERE / 'cumulative.json')
    archive.require(ledger['games'] == result['games'] and ledger['zero']==result['zero'] and
                    ledger['paired_openings'] == result['openings'] and
                    ledger['logged_games'] == result['games_with_logs'])
    for t, u in zip(ledger['logged'], result['timing'], strict=True):
        archive.require(all(t[k] == u[k] for k in t))
    return result


if __name__ == '__main__':
    print(json.dumps(recount(Path(sys.argv[1])), indent=2))
