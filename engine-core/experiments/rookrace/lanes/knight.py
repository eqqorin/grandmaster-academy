"""Check the intermediate choice seen on ply 37 at the smaller budgets."""
import json
from pathlib import Path
import sys
import chess.engine
from delay import HERE, load, require, digest, configure, search, check, cases, REF_LIMIT


def inspect(ref):
    (b, event), = cases(HERE)
    probe = load(HERE/'budgets.json')['decisions'][-1]
    require(probe['ply'] == event['ply'] and probe['played'] == event['move'])
    previous = load(HERE/'delay.json')['results'][0]
    require(previous['case'] == event)
    move, = sorted(set(probe['choices']) - {r['choice'] for r in previous['forced']})
    if ref is None:
        result = load(HERE/'knight.json')
    else:
        require(digest(ref) == load(HERE/'screen.json')['engines'][2])
        with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=180) as sf:
            require(configure(sf, True) == load(HERE/'verified.json')['reference'])
            result = search(sf, b, REF_LIMIT, move)
    require(result['choice'] == move)
    check(b, result, REF_LIMIT)
    return result


if __name__ == '__main__':
    print(json.dumps(inspect(None if sys.argv[1] == '--audit' else Path(sys.argv[1])), indent=2))
