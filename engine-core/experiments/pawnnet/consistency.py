"""Cross-check cached Rust inference against NumPy on every sampled position."""
from collections import Counter
import json
from pathlib import Path
import re
import subprocess
import sys
import chess
import numpy as np

from corpus import digest, features, load, require, HERE, ROOT, fingerprint
from fit import predict
from branches_cf import positions


def validate(work):
    fit = load(HERE / 'fit.json')
    w = HERE / 'weights.rs'
    require(digest(w) == fit['sha256'])
    lines = w.read_text().splitlines()
    div = fit['choice']['divisor']
    require(lines[1].endswith(f'= {1024 * div};'))
    b, v = [json.loads(line.split(' = ')[1][:-1]) for line in lines[2:4]]
    params = np.array(json.loads('\n'.join(lines[4:]).split(' = ')[1][:-1].replace(',\n]', ']')))
    require(params.shape == (224, 32) and len(b) == len(v) == 32)
    model = (params, np.array(b), np.array(v))
    require(max(abs(a).max() for a in model[:2]) <= 768 and abs(model[2]).max() <= 4096)
    path = work / 'positions.jsonl'
    require(digest(path) == fit['inputs']['source'])
    rows = [json.loads(s) for s in path.read_text().splitlines()]
    groups = set(row[1] for row in rows)
    held_out = {tuple(sorted(features(board))) for board, _ in positions()}
    with (ROOT / 'escapes/development.pgn').open() as stream:
        for i in range(192):
            g = chess.pgn.read_game(stream)
            if i >= 140:
                board = g.board()
                for m in list(g.mainline_moves())[:8]:
                    board.push(m)
                require(fingerprint(' '.join(board.fen().split()[:4])) not in groups)
    exe = work / 'trial/target/release/eval_probe'
    raw = ''.join(r[2] + '\n' for r in rows)
    scores = subprocess.check_output([str(exe.resolve())], input=raw, text=True)
    lines = scores.splitlines()
    require(len(rows) == len(lines) == fit['inputs']['raw'])
    changed = Counter()
    for start in range(0, len(rows), 512):
        part = rows[start:start+512]
        x = np.zeros((2, len(part), 224))
        targets = []
        for i, (split, _, fen, base) in enumerate(part):
            board = chess.Board(fen)
            a, z = features(board)
            require(tuple(sorted((a, z))) not in held_out)
            x[0, i, list(a)] = x[1, i, list(z)] = 1
            actual, residual = map(int, lines[start+i].split())
            require(residual == 0)
            targets.append((actual - base) * (1 if board.turn else -1))
            if actual != base:
                changed[split] += 1
        require(np.array_equal(predict(x, model, div), targets))
    log = (work / 'build.log').read_text()
    tests = sorted(re.findall(r'^test (\S+) \.\.\. ok$', log, flags=re.M))
    require('Finished '+chr(96)+'dev'+chr(96) in log and 'warning:' not in log and 'FAILED' not in log)
    require(len(tests) == sum(map(int, re.findall(r'test result: ok\. (\d+) passed', log))))
    require({'start', 'kiwipete', 'avoid_mate_in_three_if_four_is_available'} <= set(tests))
    require(sum('pawnnet_tests' in t for t in tests) == 3)
    files = {k: digest(work / 'trial' / k) for k in
             ('target/release/uci', 'target/release/eval_probe', 'src/search.rs', 'src/eval.rs',
              'src/eval/network.rs', 'src/eval/weights.rs')}
    return dict(samples=len(rows), matched=len(rows), files=files, tests=tests, clippy=True,
                nonzero=changed, reserved_openings=52, reserved_overlap=0)


if __name__ == '__main__':
    print(json.dumps(validate(Path(sys.argv[1])), indent=2))
