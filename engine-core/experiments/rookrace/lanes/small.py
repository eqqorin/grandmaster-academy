"""Test what the speed build can do on stalled boards at small fixed budgets."""
from hashlib import sha256
from pathlib import Path
import json
import sys
import chess

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'dispatch'))
from probe import Engine, check, require, digest

LIMITS = [1, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384]


def load(name):
    return json.loads((HERE/name).read_text())


def cases():
    evidence = load('all-external.json')
    files = {p.name:p for p in HERE.parents[1].rglob('*.jsonl')
             if p.name in {r['log'] for r in evidence['zero']}}
    hashes = {k+'.jsonl':v for k,v in evidence['logs']}
    for e in evidence['zero']:
        path = files[e['log']]
        require(sha256(path.read_bytes()).hexdigest() == hashes[path.name] and e['side'] == 0)
        pairs = list(map(json.loads, path.read_text().splitlines()))[1:-1]
        pair, = [r for r in pairs if r['index'] + 1 == e['round']]
        j = e['ply'] - 1 - len(pair['opening'].split())
        g, = [g for g in pair['games'] if g['white'] == j%2]
        require(g['search'][j] == [0, 0])
        board = chess.Board()
        for u in pair['opening'].split() + g['moves'].split()[:j]:
            board.push_uci(u)
        require(board.fen() == e['fen'] and board.san(board.parse_uci(g['moves'].split()[j])) == e['played'])
        yield board, e


def run(exe):
    require(digest(exe) == load('screen.json')['engines'][1])
    with Engine(exe) as engine:
        for b, e in cases():
            lines = []
            for n in LIMITS:
                engine.reset()
                line, _ = engine.go(b, f'nodes {n}')
                lines.append(line)
            yield dict(case=e, lines=lines)


def verify(rows):
    details = []
    for (b, e), row in zip(cases(), rows, strict=True):
        require(row['case'] == e)
        moves = []
        for n, line in zip(LIMITS, row['lines'], strict=True):
            check(b, line)
            require(0 < line[0] <= n)
            moves.append(b.san(b.parse_uci(line[-1].split()[0])))
        details.append(dict(log=e['log'], ply=e['ply'], played=e['played'],
                            choices=moves, depths=[x[1] for x in row['lines']]))
    return dict(engine=load('screen.json')['engines'][1], limits=LIMITS, decisions=details,
                completed=[sum(v['depths'][i] > 0 for v in details) for i in range(len(LIMITS))])


if __name__ == '__main__':
    if sys.argv[1] == '--audit':
        print(json.dumps(verify(load('small.json')), indent=2))
    else:
        sample = list(run(Path(sys.argv[1])))
        verify(sample)
        print(json.dumps(sample, separators=(',', ':')))
