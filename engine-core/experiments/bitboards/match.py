"""A paired timing screen from move one and the five existing UCI test lines."""
from argparse import ArgumentParser, Namespace
import io
import json
import math
from pathlib import Path
from statistics import median
import sys

import chess
import chess.engine
import chess.pgn

CORE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(CORE / 'scripts'))
from archive_match import replay
from gauntlet import digest, paired, summarize
from match_report import validate_search

OPENINGS = CORE / 'tests' / 'openings.txt'
STOCKFISH = '2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd'


def starts():
    for i, line in enumerate(['', *OPENINGS.read_text().splitlines()]):
        b = chess.Board()
        for move in line.split():
            b.push_uci(move)
        if b.turn != chess.WHITE or b.is_game_over():
            raise ValueError('Unexpected opening')
        yield i, b


def run(path, candidate, opponent, reference):
    hashes = [digest(p) for p in (candidate, opponent)]
    if hashes[0] == hashes[1] or (hashes[1] == STOCKFISH) != reference:
        raise ValueError('Wrong opponent or duplicate binary')
    ms = 150 if reference else 50
    config = Namespace(binaries=[candidate.resolve(), opponent.resolve()],
                       limit=chess.engine.Limit(time=ms / 1000), full_reference=reference)
    with path.open('x') as output:
        def emit(row):
            print(json.dumps(row, separators=(',', ':')), file=output, flush=True)
        emit(dict(engine_sha256=hashes, openings_sha256=digest(OPENINGS), ms=ms,
                  nodes=None, full_reference=reference, jobs=1))
        rows = []
        for opening in starts():
            row = paired(config, opening)
            emit(row)
            rows.append(row)
            print(len(rows), 'pairs', summarize(rows), flush=True)
        emit(dict(complete=True, **summarize(rows)))


def audit(path):
    header, *pairs, summary = [json.loads(line) for line in path.read_text().splitlines()]
    ref = header['full_reference']
    if (header['openings_sha256'] != digest(OPENINGS) or header['jobs'] != 1
            or header['nodes'] is not None or header['ms'] != (150 if ref else 50)
            or ref != (header['engine_sha256'][1] == STOCKFISH)
            or len(header['engine_sha256']) != 2 or len(set(header['engine_sha256'])) != 2
            or summary != dict(complete=True, **summarize(pairs))):
        raise ValueError('Inconsistent match')
    records = []
    times = [[], []]
    for pair, (index, start) in zip(pairs, starts(), strict=True):
        if (pair['index'] != index or pair['opening'] != ' '.join(m.uci() for m in start.move_stack)
                or pair['engines'] != pairs[0]['engines']
                or pair.get('reference') != pairs[0].get('reference')
                or [g['white'] for g in pair['games']] != [index % 2, 1 - index % 2]):
            raise ValueError('Wrong players, colors or opening')
        if ref and (pair['reference']['name'] != 'Stockfish 19'
                    or pair['reference']['network'] != 'nn-1a298aa575a0.nnue'):
            raise ValueError('Unexpected reference engine')
        for game in pair['games']:
            length = len(game['moves'].split())
            validate_search(game, length)
            for side, values in enumerate(game['elapsed_ms']):
                if (len(values) != length // 2 + (side == game['white']) * (length % 2)
                        or any(not math.isfinite(t) or t < 0 for t in values)):
                    raise ValueError('Inconsistent move timing')
                times[side].extend(values)
            record = chess.pgn.read_game(io.StringIO(replay(header, pair, game, start)))
            if record is None or record.errors:
                raise ValueError('Bad PGN')
            record.headers['OpeningPlies'] = str(len(start.move_stack))
            record.headers['Event'] = 'Crownforge bitboard comparison'
            records.append(str(record))
    pgn = path.with_suffix('.pgn')
    data = '\n\n'.join(records) + '\n'
    if pgn.exists():
        if pgn.read_text() != data:
            raise ValueError('Published PGN differs from replay')
    else:
        pgn.write_text(data)
    print(json.dumps(dict(**summary, games=len(records), plies_after_opening=sum(map(len, times)),
                          median_elapsed_ms=[median(t) for t in times],
                          pgn_sha256=digest(pgn), log_sha256=digest(path)), indent=2))


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('log', type=Path)
    parser.add_argument('--play', nargs=2, type=Path, metavar=('CANDIDATE', 'OPPONENT'))
    parser.add_argument('--reference', action='store_true')
    args = parser.parse_args()
    if args.play:
        run(args.log, *args.play, args.reference)
    audit(args.log)
