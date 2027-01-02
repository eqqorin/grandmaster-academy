"""Use an expired UCI session for every position. Never count an expired response as a search."""
import json
from pathlib import Path
import subprocess
import sys

import chess.engine
import chess.pgn

from keys import HERE, load, diagram, require, digest
from archive import MATCHES
from decisions import search, configure, check


def events():
    sources = {tag: (HERE.parent/name).with_name(tag+'.pgn') for name, tag in MATCHES}
    archive = load(HERE/'archive.json')
    provenance = {r['pgn']: r['pgn_sha256'] for r in archive['reports']}
    for r in archive['zero']:
        p = sources[Path(r['log']).stem]
        require(digest(p) == provenance[p.name])
        with p.open() as f:
            while (game := chess.pgn.read_game(f)):
                if int(game.headers['Round']) != r['round']:
                    continue
                b = game.board()
                for move in game.mainline_moves():
                    if b.ply()+1 == r['ply'] and b.fen() == r['fen']:
                        color = 'White' if b.turn else 'Black'
                        if game.headers[color].startswith('gma-engine-'):
                            require(b.san(move) == r['played'])
                            yield b, r
                    b.push(move)


def inputs():
    cases = [(b.copy(), r) for b, r in events()]
    require(len(cases) == 6)
    seen = set()
    ordinary = []
    quizzes = Path('assets/problems.json')
    require(digest(quizzes) == load(HERE/'bench-both.json')['puzzles'])
    for _, fen, line, _, theme in load(quizzes):
        if theme == 'mateIn1' or fen in seen:
            continue
        seen.add(fen)
        b = chess.Board(fen)
        ordinary.append((b, b.parse_uci(line[0])))
    exact = [diagram(bytes.fromhex(key))[:2] for key in load(HERE/'keys.json')['keys']]
    require(len(ordinary) == 1279 and len(exact) == 1810)
    return cases, ordinary, exact


def request(b):
    p = b.copy()
    history = []
    for _ in range(min(p.halfmove_clock, 100, len(p.move_stack))):
        p.pop()
        history.append(p.fen())
    return '|'.join([b.fen(), *reversed(history)])


def tally(rows, moves):
    counts = dict(positions=len(rows), original=0, trial=0, gained=0, lost=0, changed=0)
    for (b, wanted), (a, c) in zip(rows, moves, strict=True):
        old, new = b.parse_uci(a), b.parse_uci(c)
        require(b.is_legal(old) and b.is_legal(new))
        counts['original'] += old == wanted
        counts['trial'] += new == wanted
        counts['gained'] += old != wanted == new
        counts['lost'] += old == wanted != new
        counts['changed'] += old != new
    return counts


def collect(work, ref, groups):
    src = work/'emergency'
    driver = src/'target/release/budget'
    uci = src/'target/release/uci'
    cases, ordinary, exact = groups
    records = cases + ordinary + exact
    data = ''.join(request(b)+'\n' for b, _ in records)
    rows = subprocess.check_output([driver], text=True, input=data).splitlines()
    require(len(rows) == len(records))
    moves = [r.split() for r in rows]
    require(digest(ref) == load(HERE/'verified.json')['sha256'])
    checks = []
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=90) as sf:
        require(configure(sf, True) == load(HERE/'verified.json')['reference'])
        for (b, r), pair in zip(cases, moves[:len(cases)], strict=True):
            options = sorted({b.san(b.parse_uci(m)) for m in pair})
            checks.append([search(sf, b, 240000, m) for m in options])
    return dict(source=digest(src/'src/search.rs'), driver=digest(driver), uci=digest(uci),
                reference=digest(ref), archive=digest(HERE/'archive.json'),
                original=' '.join(r[0] for r in moves), trial=' '.join(r[1] for r in moves),
                checks=checks)


def audit(record, groups):
    cases, ordinary, exact = groups
    require(record['archive'] == digest(HERE/'archive.json'))
    require(record['reference'] == load(HERE/'verified.json')['sha256'])
    moves = list(zip(record['original'].split(), record['trial'].split(), strict=True))
    results = []
    for (b, r), (a, c), lines in zip(cases, moves[:len(cases)], record['checks'], strict=True):
        old = b.san(b.parse_uci(a))
        new = b.san(b.parse_uci(c))
        require(old == r['played'])
        require(sorted({old, new}) == [line['choice'] for line in lines])
        for line in lines:
            check(b, line, 240000)
        scores = {line['choice']: line['score'] for line in lines}
        results.append(dict(log=r['log'], round=r['round'], ply=r['ply'], old=old, trial=new,
                            original_score=scores[old], trial_score=scores[new]))
    stop = len(cases) + len(ordinary)
    return dict(cases=results, ordinary=tally(ordinary, moves[len(cases):stop]),
                exact=tally(exact, moves[stop:]))


if __name__ == '__main__':
    groups = inputs()
    if sys.argv[1] == '--audit':
        print(json.dumps(audit(load(HERE/'fallback.json'), groups), indent=2))
    else:
        data = collect(Path(sys.argv[1]), Path(sys.argv[2]), groups)
        audit(data, groups)
        print(json.dumps(data, indent=2))
