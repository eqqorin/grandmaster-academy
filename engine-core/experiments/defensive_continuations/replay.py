"""Play a predeclared set of continuations, or all changed archive decisions."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn
from probe import HERE, STOCKFISH, configure, digest, start
from gauntlet import play
from match_report import validate_search

sys.path.insert(0, str(HERE.parent / 'conversion'))
from decisions import record


def run(job):
    index, source, b, nodes, label, path, ref, expected = job
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=120))
                   for p in (path, ref)]
        configure(engines[0])
        settings = configure(engines[1], True)
        result = play(engines, b, int(not b.turn), chess.engine.Limit(nodes=nodes))
    # The trace starts with Crownforge even when the FEN has Black to play.
    validate_search(dict(result, white=0), len(result['moves'].split()))
    first = b.san(b.parse_uci(result['moves'].split()[0]))
    if expected and first != expected:
        raise ValueError('Archive mismatch')
    pgn = record(b, index, label, result).replace('NodesPerMove "20000"', f'NodesPerMove "{nodes}"')
    print(index, source, label, nodes, first, result['score'], result['termination'], flush=True)
    return dict(source=source, fen=b.fen(), budget=nodes, version=label, first=first, **result), pgn, settings


if __name__ == '__main__':
    prior, trial, ref = map(Path, sys.argv[1:4])
    name = sys.argv[4]
    hashes = list(map(digest, [prior, trial, ref]))
    if hashes[-1] != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    if name == 'line':
        positions = [(ply, start(ply), n, {}) for ply, n in
                     [(38, 20000), (48, 20000), (58, 20000), (62, 20000), (58, 10000), (58, 50000)]]
    elif name == 'changes':
        archive = json.loads((HERE / 'archive.json').read_text())
        if archive['sha256'] != hashes or archive['nodes'] != 20000:
            raise ValueError('Wrong archive')
        positions = [(i, chess.Board(row['fen']), 20000, row)
                     for i, row in enumerate(archive['positions'], 1) if row['prior'] != row['trial']]
    else:
        raise ValueError('Expected line or changes')
    jobs = []
    for source, board, n, row in positions:
        for label, path in [('prior', prior), ('trial', trial)]:
            jobs.append((len(jobs)+1, source, board.copy(), n, label, path, ref, row.get(label)))
    with ThreadPoolExecutor(2) as pool:
        data = list(pool.map(run, jobs))
    report = dict(sha256=hashes, games=[g for g, _, _ in data],
                  settings=data[0][2] if data else None)
    (HERE / (name + '.pgn')).write_text('\n\n'.join(pgn for _, pgn, _ in data) + '\n')
    (HERE / (name + '.json')).write_text(json.dumps(report, separators=(',', ':')) + '\n')
