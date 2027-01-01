"""Deeper decision check. One untouched move per test opening, no game history."""
from contextlib import ExitStack
from math import comb
import json
from pathlib import Path
import sys

import chess.engine
from corpus import HERE, digest, fingerprint, load, require
from branches_cf import check, configure, search
from fit import labels

NATIVE = 12000
REF = 120000


def sample(work):
    buckets, info = labels(work)
    meta = load(HERE / 'fit.json')
    require(info == meta['inputs'])
    by_opening = {}
    for group, fen, *_ in buckets['test']:
        by_opening.setdefault(group, []).append(fen)
    require(len(by_opening) == meta['test']['openings'] == 82)
    for group in sorted(by_opening):
        fen = min(by_opening[group], key=fingerprint)
        yield chess.Board(fen), fingerprint(fen)


def probe(work, parent, trial, ref):
    h = load(HERE / 'screen.json')['engines']
    paths = [parent, trial, ref]
    engines = [digest(p) for p in paths]
    require(engines == [h[3], h[1], h[2]])
    with ExitStack() as stack:
        a, b, sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),
                                                                        timeout=120)) for p in paths]
        configure(a)
        configure(b)
        require(configure(sf, True) == load(HERE / 'fit.json')['inputs']['settings'])
        rows = []
        for board, key in sample(work):
            choices = [search(e, board, NATIVE) for e in (a, b)]
            compare = sorted({r['choice'] for r in choices})
            forced = [search(sf, board, REF, m) for m in compare] if len(compare) == 2 else []
            rows.append(dict(key=key, choices=choices, forced=forced))
    return dict(engines=engines, source=digest(HERE / 'fit.json'), rows=rows)


def audit(work, evidence):
    h = load(HERE / 'screen.json')['engines']
    require(evidence['source'] == digest(HERE / 'fit.json'))
    require(evidence['engines'] == [h[3], h[1], h[2]])
    deltas = []
    different = 0
    for (board, key), row in zip(sample(work), evidence['rows'], strict=True):
        require(row['key'] == key and len(row['choices']) == 2)
        for line in row['choices']:
            check(board, line, NATIVE)
            require(line['used'] <= NATIVE)
        a, b = (r['choice'] for r in row['choices'])
        require([r['choice'] for r in row['forced']] == (sorted([a, b]) if a != b else []))
        if a == b:
            deltas.append(0)
            continue
        different += 1
        scores = {}
        for line in row['forced']:
            check(board, line, REF)
            scores[line['choice']] = line['score']
        deltas.append(scores[b] - scores[a])
    pos, neg = sum(x > 0 for x in deltas), sum(x < 0 for x in deltas)
    n = pos + neg
    p = min(1, 2 * sum(comb(n, k) for k in range(min(pos, neg) + 1)) / 2**n)
    return dict(openings=len(deltas), changed=different, better=pos, worse=neg,
                changed_but_tied=different-n, sign_two_sided=p, net_cp=sum(deltas),
                deltas_cp=deltas, largest_gain=max(deltas), largest_loss=min(deltas))


if __name__ == '__main__':
    work = Path(sys.argv[1])
    if sys.argv[2] == '--audit':
        result = audit(work, load(HERE / 'moves.json'))
    else:
        result = probe(work, *map(Path, sys.argv[2:]))
        audit(work, result)
    print(json.dumps(result, indent=2))
