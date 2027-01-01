"""Inspect all recorded opportunities to survive the last six plies."""
import json
from pathlib import Path
import sys
from contextlib import ExitStack

import chess.pgn
import chess.engine
from delay import HERE, digest, require, load, search, configure, check

LIMIT = 240000
LEVELS = (12000, 150000, 600000)


def cases():
    base = HERE / 'firstpass-external.pgn'
    data = load(HERE / 'tactics.json')
    manifest = load(HERE / 'matches.json')['firstpass-external']
    log = base.with_suffix('.jsonl')
    require(digest(base) == data['source'] == manifest['pgn_sha256'])
    require(digest(log) == manifest['log_sha256'])
    pairs = list(map(json.loads, log.read_text().splitlines()))[1:-1]
    games = [g for pair in pairs for g in pair['games']]
    with base.open() as file:
        for g, r in zip(games, data['records'], strict=True):
            game = chess.pgn.read_game(file)
            require(not game.errors and int(game.headers['Round']) == r['round'])
            require(r['side'] == 'wb'[g['white']])
            for t in r['turns']:
                if not t['safe']:
                    continue
                b=game.board()
                moves=list(game.mainline_moves())
                ply=t['ply']
                for m in moves[:ply-1]:
                    b.push(m)
                require(moves[ply-1].uci()==t['played'] and t['played'] not in t['safe'])
                n,d=g['search'][ply-17]
                require(n>0 and d>0)
                yield b,dict(round=r['round'],side=r['side'],ply=ply,actual=b.san(moves[ply-1]),
                             alternatives=[[b.san(m),m.uci() not in t['safe']] for m in b.legal_moves],
                             horizon=2,nodes=n,depth=d,fen=b.fen())
            for s in r['escapes']:
                b = game.board()
                moves = list(game.mainline_moves())
                ply = s['ply']
                for m in moves[:ply-1]:
                    b.push(m)
                require(b.fen() == s['fen'] and ply + 5 == len(moves))
                require(b.san(moves[ply-1]) == s['actual'])
                require(set(b.san(m) for m in b.legal_moves) == {k for k, _ in s['byMove']})
                n, d = g['search'][ply-17]
                require(n > 0 and d > 0)
                yield b, dict(round=r['round'], side=r['side'], ply=ply, actual=s['actual'],
                              alternatives=s['byMove'], horizon=3, nodes=n, depth=d, fen=b.fen())


def run(trial, ref):
    require([digest(p) for p in (trial, ref)] == load(HERE / 'screen.json')['engines'][1:3])
    with ExitStack() as stack:
        cf, sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),
                                                                         timeout=120)) for p in (trial, ref)]
        configure(cf)
        require(configure(sf, True) == load(HERE / 'verified.json')['reference'])
        for b, case in cases():
            yield dict(case=case, searches=[search(cf, b, n) for n in (case['nodes'], *LEVELS)],
                       forced=[search(sf, b, LIMIT, m) for m, _ in case['alternatives']])


def audit(data):
    for (b, case), row in zip(cases(), data, strict=True):
        require(row['case'] == case)
        for n, s in zip((case['nodes'], *LEVELS), row['searches'], strict=True):
            check(b, s, n)
            require(s['used'] <= n)
        for (m, _), forced in zip(case['alternatives'], row['forced'], strict=True):
            require(m == forced['choice'])
            check(b, forced, LIMIT)


if __name__ == '__main__':
    results = load(HERE / 'last.json') if sys.argv[1] == '--audit' else list(run(*map(Path, sys.argv[1:])))
    audit(results)
    print(json.dumps(results, indent=2))
