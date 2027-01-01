"""Play the three changed archive decisions through to a terminal outcome from the same FEN."""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess
import chess.engine
from diagnose import HERE, STOCKFISH, configure, digest
from gauntlet import play
from match_report import validate_search
sys.path.insert(0, str(HERE.parent / 'conversion'))
from decisions import NODES, record


def run(args):
    index, row, label, binary, reference = args
    b = chess.Board(row['fen'])
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                   for p in (binary, reference)]
        configure(engines[0])
        configure(engines[1], True)
        result = play(engines, b, int(not b.turn), chess.engine.Limit(nodes=NODES))
    validate_search(dict(result, white=0), len(result['moves'].split()))
    if b.san(b.parse_uci(result['moves'].split()[0])) != row[label]:
        raise ValueError('Could not reproduce the measured move')
    pgn = record(b, index, label, result)
    print(index, label, row[label], result['score'], result['termination'], flush=True)
    return dict(index=index, version=label, fen=row['fen'], **result), pgn


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('paths', type=Path, nargs=3)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    archive = json.loads((HERE / 'archives.json').read_text())
    hashes = list(map(digest, args.paths))
    if hashes != archive['sha256'] or hashes[-1] != STOCKFISH or archive['nodes'] != NODES:
        raise ValueError('Wrong trial')
    jobs = [(i, row, label, exe, args.paths[-1]) for i, row in enumerate(archive['positions'], 1)
            if row['prior'] != row['trial']
            for label, exe in zip(['prior', 'trial'], args.paths[:2], strict=True)]
    with ThreadPoolExecutor(3) as pool:
        results, games = zip(*pool.map(run, jobs), strict=True)
    report = dict(sha256=hashes, nodes=NODES, reference=archive['reference'], games=results)
    args.output.with_suffix('.pgn').write_text('\n\n'.join(games) + '\n')
    args.output.with_suffix('.json').write_text(json.dumps(report, indent=2) + '\n')
