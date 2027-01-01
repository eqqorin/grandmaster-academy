"""Repeat all disagreements of at least a pawn remaining after 2.4M Crownforge nodes."""
import json
from pathlib import Path
import sys
import chess.engine
from opening import HERE, load, search, check, require, digest, configure, cases, audit

LIMIT = 2400000


def selected():
    info = load(HERE / 'shortfalls.json')
    require(audit(load(HERE / 'decisions.json')) == info)
    for (g, seq), r in zip(cases(), info['rows'], strict=True):
        require(g['game'] == r['game'])
        if r['gaps'][-1] < 100:
            continue
        b, played = next((b, m) for b, m in seq if b.ply() + 1 == r['ply'])
        require(played == r['played'] and b.fen() == r['fen'])
        yield b, r


def run(ref):
    require(digest(ref) == load(HERE / 'verified.json')['sha256'])
    out = []
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=180) as sf:
        require(configure(sf, True) == load(HERE / 'verified.json')['reference'])
        for b, r in selected():
            free = search(sf, b, LIMIT)
            moves = sorted({free['choice'], *r['scores']})
            forced = [search(sf, b, LIMIT, m) for m in moves]
            out.append(dict(game=r['game'], free=free, forced=forced))
            print(r['game'], file=sys.stderr, flush=True)
    return dict(source=digest(HERE / 'shortfalls.json'), reference=digest(ref), rows=out)


def verify(data):
    require(data['source'] == digest(HERE / 'shortfalls.json'))
    require(data['reference'] == load(HERE / 'verified.json')['sha256'])
    out = []
    for (b, r), sample in zip(selected(), data['rows'], strict=True):
        require(sample['game'] == r['game'])
        check(b, sample['free'], LIMIT)
        best = sample['free']['choice']
        require([s['choice'] for s in sample['forced']] == sorted({best, *r['scores']}))
        for s in sample['forced']:
            check(b, s, LIMIT)
        scores = {s['choice']:s['score'] for s in sample['forced']}
        trial = r['deep'][-1]
        out.append(dict(game=r['game'], round=r['round'], side=r['side'], ply=r['ply'],
                        played=r['played'], trial=trial, reference=best, scores=scores,
                        from_play=scores[best]-scores[r['played']], from_deep=scores[best]-scores[trial]))
    return out


if __name__ == '__main__':
    if sys.argv[1:] == ['--audit']:
        print(json.dumps(verify(load(HERE / 'recheck.json')), indent=2))
    else:
        results = run(Path(sys.argv[1]))
        verify(results)
        print(json.dumps(results, indent=2))
