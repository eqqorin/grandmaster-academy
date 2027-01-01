"""Score every changed opening decision and every retry choice at one million nodes."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

import chess
import chess.engine
from review import HERE, STOCKFISH, analyze, configure, digest


def jobs():
    for group in ('original', 'openings'):
        for row in json.loads((HERE / (group + '.json')).read_text())['records']:
            if 'delta' not in row:
                continue
            b = chess.Board()
            for move in row['history'].split():
                b.push_uci(move)
            if b.fen() != row['fen']:
                raise ValueError('Mismatched position')
            choices = [row[key]['san'] for key in ('prior', 'trial')]
            for retry in row.get('retries', {}).values():
                choices.extend(retry)
            yield group, row['index'], b, list(dict.fromkeys(choices))


def probe(job):
    group, index, board, choices = job
    evaluations = {}
    with chess.engine.SimpleEngine.popen_uci(str(binary), timeout=120) as engine:
        configure(engine, True)
        for san in choices:
            cp, line = analyze(engine, board, 1_000_000, board.parse_san(san))
            evaluations[san] = dict(cp=cp, line=board.variation_san(line[:10]))
    delta = evaluations[choices[1]]['cp'] - evaluations[choices[0]]['cp']
    print(group, index, board.ply(), delta, file=sys.stderr, flush=True)
    return dict(group=group, index=index, fen=board.fen(), choices=evaluations, delta=delta)


if __name__ == '__main__':
    binary = Path(sys.argv[1]).resolve()
    if digest(binary) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    with ThreadPoolExecutor(4) as pool:
        checks = list(pool.map(probe, jobs()))
    print(json.dumps(dict(sha256=STOCKFISH, nodes=1_000_000, checks=checks), indent=2))
