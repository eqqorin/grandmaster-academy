"""Postgame analysis of the first ten decisions from every external game."""
from pathlib import Path
import json
import sys
import chess.engine
import chess.pgn

from delay import HERE, load, require, digest, search, check, configure
from early import SHORT, LONG, BUDGETS, target, moves, gap

TAG = 'rookrace-external'
SOURCE = HERE / (TAG + '.pgn')


def cases():
    manifest = load(HERE / 'matches.json')[TAG]
    require(digest(SOURCE) == manifest['pgn_sha256'] and manifest['opening_pairs'] == 12)
    with SOURCE.open() as f:
        for i in range(24):
            g = chess.pgn.read_game(f)
            rnd = manifest['offset'] + 1 + i // 2
            require(g and not g.errors and int(g.headers['Round']) == rnd)
            white = g.headers['White'].startswith('gma-engine-')
            require(white == (i % 2 != rnd % 2) and
                    g.headers['Black' if white else 'White'].startswith('Stockfish 19'))
            seq = []
            b = g.board()
            for mv in g.mainline_moves():
                if b.ply() >= 16 and b.turn == white:
                    seq.append((b.copy(), b.san(mv)))
                    if len(seq) == 10:
                        break
                b.push(mv)
            require(len(seq) == 10)
            yield dict(game=i + 1, round=rnd, side='w' if white else 'b'), seq
        require(chess.pgn.read_game(f) is None)


def run(engine, ref):
    ids = [digest(engine), digest(ref)]
    require(ids == load(HERE / 'screen.json')['engines'][1:3])
    rows = []
    with chess.engine.SimpleEngine.popen_uci(str(engine.resolve()), timeout=180) as cf, \
            chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=180) as sf:
        configure(cf)
        require(configure(sf, True) == load(HERE / 'verified.json')['reference'])
        for info, seq in cases():
            scans = []
            for b, played in seq:
                free = search(sf, b, SHORT)
                forced = free if free['choice'] == played else search(sf, b, SHORT, played)
                scans.append([free, forced])
            i = target(scans)
            b, played = seq[i]
            free = search(sf, b, LONG)
            deep = [search(cf, b, n) for n in BUDGETS]
            scores = [search(sf, b, LONG, m) for m in moves(played, free, scans[i], deep)]
            rows.append(dict(info=info, scans=scans, free=free, deep=deep, scores=scores))
            print(info['game'], file=sys.stderr, flush=True)
    return dict(engines=ids, source=digest(SOURCE), rows=rows)


def audit(data):
    require(data['source'] == digest(SOURCE))
    require(data['engines'] == load(HERE / 'screen.json')['engines'][1:3])
    table = []
    for (info, seq), row in zip(cases(), data['rows'], strict=True):
        require(info == row['info'])
        for (b, played), pair in zip(seq, row['scans'], strict=True):
            require(len(pair) == 2 and pair[1]['choice'] == played)
            for s in pair:
                check(b, s, SHORT)
            if pair[0]['choice'] == played:
                require(pair[0] == pair[1])
        i = target(row['scans'])
        b, played = seq[i]
        check(b, row['free'], LONG)
        for s, n in zip(row['deep'], BUDGETS, strict=True):
            check(b, s, n)
            require(s['used'] <= n)
        for s in row['scores']:
            check(b, s, LONG)
        choices = moves(played, row['free'], row['scans'][i], row['deep'])
        require(choices == [s['choice'] for s in row['scores']])
        scores = {s['choice']:s['score'] for s in row['scores']}
        ref = row['free']['choice']
        probes = [s['choice'] for s in row['deep']]
        table.append(dict(**info, ply=b.ply()+1, fen=b.fen(), played=played, reference=ref,
                          screen=gap(row['scans'][i]), scores=scores, deep=probes,
                          gaps=[scores[ref]-scores[m] for m in [played, *probes]]))
    return dict(scanned=10*len(table), selected=len(table),
                mate_scores=sum(any(abs(n) >= 4000 for n in r['scores'].values()) for r in table),
                shortfalls=[dict(limit=n, at_least_100=sum(r['gaps'][i] >= 100 for r in table),
                                 positive=sum(r['gaps'][i] > 0 for r in table),
                                 negative=sum(r['gaps'][i] < 0 for r in table))
                            for i, n in enumerate(['game', *BUDGETS])], rows=table)


if __name__ == '__main__':
    if sys.argv[1:] == ['--audit']:
        print(json.dumps(audit(load(HERE / 'decisions.json')), indent=2))
    elif sys.argv[1:] == ['--check']:
        print(len(list(cases())), SHORT, LONG, BUDGETS)
    else:
        result = run(*map(Path, sys.argv[1:]))
        audit(result)
        print(json.dumps(result, separators=(',', ':')))
