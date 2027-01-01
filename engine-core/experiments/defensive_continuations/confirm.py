"""Post-hoc replication of the drawn replay and two games from move one."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
from probe import HERE, STOCKFISH, check, configure, digest, start
from replay import play, record, run, validate_search


def compare(ref, games):
    parent, trial = games[2:4]
    b = start(48)
    for a, c in zip(parent['moves'].split(), trial['moves'].split()):
        if a != c:
            break
        b.push_uci(a)
    else:
        raise ValueError('No change')
    if b.turn != chess.WHITE:
        raise ValueError('Unexpected divergence')
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=120) as sf:
        configure(sf, True)
        return dict(fen=b.fen(), best=check(sf, b), prior=check(sf, b, b.parse_uci(a)),
                    trial=check(sf, b, b.parse_uci(c)))


def normal(path, ref):
    records, results = [], []
    for white in (0, 1):
        with ExitStack() as stack:
            engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=120))
                       for p in (path, ref)]
            configure(engines[0])
            settings = configure(engines[1], True)
            b = chess.Board()
            result = play(engines, b, white, chess.engine.Limit(time=0.15))
        validate_search(result, len(result['moves'].split()))
        game = record(b, white+1, 'trial', result)
        records.append(game.replace('NodesPerMove "20000"', 'MillisecondsPerMove "150"')
                       .replace('Crownforge decision replay', 'Crownforge from move one'))
        results.append(result)
        print(white, result['score'], result['termination'], flush=True)
    return records, results, settings


if __name__ == '__main__':
    prior, trial, ref = map(Path, sys.argv[1:4])
    line = json.loads((HERE / 'line.json').read_text())
    hashes = list(map(digest, [prior, trial, ref]))
    if hashes != line['sha256'] or hashes[-1] != STOCKFISH:
        raise ValueError('Mismatched build')
    mode = sys.argv[4]
    if mode == 'repeat':
        report = dict(sha256=hashes, divergence=compare(ref, line['games']), games=[])
        records = []
        for n in [20000, 10000, 50000]:
            for i, (label, path) in enumerate([('prior', prior), ('trial', trial)]):
                job = (len(records)+1, 48, start(48), n, label, path, ref, None)
                game, pgn, settings = run(job)
                if n == 20000:
                    previous = line['games'][2+i]
                    for key in ('moves', 'score', 'termination'):
                        if previous[key] != game[key]:
                            raise ValueError('Failed to reproduce game')
                records.append(pgn)
                report['games'].append(game)
                report['settings'] = settings
    elif mode == 'normal':
        records, games, settings = normal(trial, ref)
        report = dict(sha256=hashes[1:], games=games, settings=settings)
    else:
        raise ValueError('Unknown mode')
    (HERE / (mode+'.pgn')).write_text('\n\n'.join(records)+'\n')
    (HERE / (mode+'.json')).write_text(json.dumps(report, separators=(',', ':'))+'\n')
