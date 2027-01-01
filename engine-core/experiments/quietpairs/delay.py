"""Replay all unsearched Crownforge turns from the external file and re-search at fixed budgets."""
from pathlib import Path
import sys
import json
import chess.pgn
import chess.engine

from examples import HERE, require, digest


def load(path):
    return json.loads(path.read_text())

sys.path.insert(0, str(HERE.parent / 'levers'))
from branches_cf import check, search, configure

LIMITS = (12000, 150000, 600000, 2400000)
REF_LIMIT = 2400000


def cases(d):
    tag = 'quietpairs-external'
    pgn = d / (tag + '.pgn')
    log = pgn.with_suffix('.jsonl')
    pairs = [json.loads(line) for line in log.read_text().splitlines()]
    require(len(pairs) == 14 and pairs[-1]['complete'])
    with pgn.open() as f:
        for pair in pairs[1:-1]:
            for r in pair['games']:
                game = chess.pgn.read_game(f)
                require(game and not game.errors and int(game.headers['Round']) == pair['index'] + 1)
                b = game.board()
                moves = list(game.mainline_moves())
                require([m.uci() for m in moves[16:]] == r['moves'].split())
                for i, move in enumerate(moves):
                    j = i - 16
                    if j >= 0 and j % 2 == r['white'] and not all(r['search'][j]):
                        yield b.copy(), dict(round=pair['index'] + 1, ply=i+1,
                                             fen=b.fen(), move=b.san(move),
                                             ms=r['elapsed_ms'][0][j // 2])
                    b.push(move)
        require(chess.pgn.read_game(f) is None)


def choices(case, retries, free):
    return sorted({case['move'], free['choice'], *(v['choice'] for v in retries)})


def run(d, exe, ref):
    require([digest(exe), digest(ref)] == load(HERE / 'screen.json')['engines'][1:3])
    results = []
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()), timeout=180) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=180) as sf:
        configure(cf)
        require(configure(sf, True) == load(HERE.parent / 'firstpass/verified.json')['reference'])
        for b, case in cases(d):
            retries = [search(cf, b, n) for n in LIMITS]
            free = search(sf, b, REF_LIMIT)
            forced = [search(sf, b, REF_LIMIT, m) for m in choices(case, retries, free)]
            results.append(dict(case=case, retries=retries, free=free, forced=forced))
    return dict(pgn=digest(d/'quietpairs-external.pgn'), log=digest(d/'quietpairs-external.jsonl'), results=results)


def validate(d, evidence):
    require(evidence['pgn'] == digest(d / 'quietpairs-external.pgn'))
    require(evidence['log'] == digest(d / 'quietpairs-external.jsonl'))
    if d == HERE:
        m = load(HERE / 'matches.json')['quietpairs-external']
        require([m['pgn_sha256'], m['log_sha256']] == [evidence['pgn'], evidence['log']])
        require(m['zero_depth'][0] == len(evidence['results']))
    for (b, case), row in zip(cases(d), evidence['results'], strict=True):
        require(row['case'] == case)
        for retry, n in zip(row['retries'], LIMITS, strict=True):
            check(b, retry, n)
            require(retry['used'] <= n)
        check(b, row['free'], REF_LIMIT)
        require([x['choice'] for x in row['forced']] == choices(case, row['retries'], row['free']))
        for x in row['forced']:
            check(b, x, REF_LIMIT)


if __name__ == '__main__':
    d = Path(sys.argv[1]).resolve()
    result = load(d / 'delay.json') if sys.argv[2] == '--audit' else run(d, *map(Path, sys.argv[2:]))
    validate(d, result)
    print(json.dumps(result, indent=2))
