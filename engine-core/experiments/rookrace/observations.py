"""Audit the previous campaign's principal variations and all new rook choices."""
from collections import Counter
from pathlib import Path
import sys
import json
import chess.engine
import chess.syzygy
from puzzles import HERE, PREVIOUS, positions, configure, load, digest, require

RAW = '7ca8ee7c461e99a81914ddd4a94ab3422dcfdc06299e01350e9a98cf74bd7f1e'


def reproduce(binary, path):
    require(digest(binary) == load(PREVIOUS / 'screen.json')['engines'][1])
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=120) as cf, path.open('x') as f:
        configure(cf)
        for i, kind, n, b, _ in positions('old'):
            if n == 120000:
                line = cf.analyse(b, chess.engine.Limit(nodes=n), game=object())
                print(json.dumps(dict(index=i, group=kind, pv=[m.uci() for m in line['pv']],
                                      score=line['score'].relative.score(mate_score=5000),
                                      depth=line['depth'], nodes=line['nodes'])), file=f)
    require(digest(path) == RAW)


def audit(raw, tables):
    require(digest(raw) == RAW)
    rows = list(map(json.loads, raw.read_text().splitlines()))
    earlier = [s for s in positions('old') if s[2] == 120000]
    counts = Counter()
    missed = []
    with chess.syzygy.open_tablebase(str(tables.resolve())) as tb:
        for (i, kind, n, b, key), r in zip(earlier, rows, strict=True):
            require(i == r['index'] and kind == r['group'] and 0 < r['nodes'] <= n)
            if kind != 'r-4-king' or r['pv'][0] == key.uci():
                continue
            counts['missed'] += 1
            counts['over_200'] += int(r['score'] > 200)
            require(tb.probe_wdl(b) == 2)
            for j, uci in enumerate(r['pv']):
                b.push_uci(uci)
                if j == 0:
                    require(tb.probe_wdl(b) == 0)
            if b.pawns.bit_count() == b.rooks.bit_count() == 1 and b.occupied.bit_count() == 4:
                wdl = tb.probe_wdl(b)
                if wdl == 0:
                    counts['one_pawn_draw'] += 1
                    missed.append([i, r['score'], b.fen()])
        summary = {}
        for family in ('old', 'wide'):
            runs = [load(HERE / (family + '-' + t + '.json'))['attempts'] for t in ('parent', 'trial')]
            tally = {}
            for (i, kind, n, b, key), a, z in zip(positions(family), *runs, strict=True):
                if not kind.startswith('r-'):
                    continue
                pair = tally.setdefault(n, [Counter(), Counter()])
                target = tb.probe_wdl(b)
                for answer, scores in zip([a, z], pair, strict=True):
                    require(answer[:2] == [i, n])
                    m = b.push_uci(answer[2])
                    actual = -tb.probe_wdl(b)
                    b.pop()
                    require((m == key) == (actual == target))
                    scores[{(2, 2): 'win', (2, 0): 'drew_a_win', (2, -2): 'lost_a_win',
                            (0, 0): 'held_draw', (0, -2): 'lost_a_draw'}[target, actual]] += 1
            summary[family] = tally
    return dict(previous_source=RAW, previous=counts, endings=missed, scores=summary)


if __name__ == '__main__':
    if sys.argv[1] == '--generate':
        reproduce(Path(sys.argv[2]), Path(sys.argv[3]))
    else:
        print(json.dumps(audit(Path(sys.argv[1]), Path(sys.argv[2])), indent=2))
