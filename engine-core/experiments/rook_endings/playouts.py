"""Play or audit both colors of every archived diagram. Keep separate from opening games."""
from argparse import ArgumentParser, Namespace
import io
import json
import math
from pathlib import Path

import chess
import chess.engine
import chess.pgn
from archive import STOCKFISH, digest, positions
from match import replay, summarize, paired, validate_search


def run(path, engines, starts):
    paths = [p.resolve() for p in engines]
    hashes = [digest(p) for p in paths]
    if hashes[1] != STOCKFISH or hashes[0] == hashes[1]:
        raise ValueError('Unexpected reference or duplicate engine')
    config = Namespace(binaries=paths, limit=chess.engine.Limit(time=0.05), full_reference=True)
    with path.open('x') as stream:
        def emit(row):
            print(json.dumps(row, separators=(',', ':')), file=stream, flush=True)
        emit(dict(engine_sha256=hashes, full_reference=True, nodes=None, ms=50, jobs=1))
        pairs = []
        for i, item in enumerate(starts):
            pair = paired(config, (i, chess.Board(item['fen'])))
            pair['start'] = item
            emit(pair)
            pairs.append(pair)
            print(i + 1, summarize(pairs), flush=True)
        emit(dict(complete=True, **summarize(pairs)))


def audit(path, starts):
    header, *pairs, summary = [json.loads(line) for line in path.read_text().splitlines()]
    if (header['engine_sha256'][1] != STOCKFISH or len(set(header['engine_sha256'])) != 2
            or not header['full_reference'] or header['ms'] != 50 or header['jobs'] != 1
            or header['nodes'] is not None or summary != dict(complete=True, **summarize(pairs))):
        raise ValueError('Invalid trial')
    games, wins = [], []
    for i, (pair, start) in enumerate(zip(pairs, starts, strict=True)):
        if (pair['index'] != i or pair['opening'] or pair['start'] != start
                or pair['engines'] != pairs[0]['engines']
                or pair['reference'] != pairs[0]['reference']
                or pair['reference']['name'] != 'Stockfish 19'
                or pair['reference']['network'] != 'nn-1a298aa575a0.nnue'
                or [g['white'] for g in pair['games']] != [i % 2, 1-i % 2]):
            raise ValueError('Wrong colors, reference or start')
        board = chess.Board(start['fen'])
        for game in pair['games']:
            # The generic trace validator numbers the first side as White.
            first = game['white'] ^ int(board.turn == chess.BLACK)
            length = len(game['moves'].split())
            validate_search(dict(game, white=first), length)
            for side, times in enumerate(game['elapsed_ms']):
                if (len(times) != length // 2 + (side == first) * (length % 2)
                        or any(not math.isfinite(t) or t < 0 for t in times)):
                    raise ValueError('Timing mismatch')
            record = chess.pgn.read_game(io.StringIO(replay(header, pair, game, board)))
            if record is None or record.errors or record.board().fen() != start['fen']:
                raise ValueError('PGN failed to round trip')
            record.headers.update(Event='Crownforge rook endgame exercise', OpeningPlies='0')
            games.append(str(record))
            if game['score'] == 1:
                wins.append(dict(diagram=i+1, game=len(games),
                                 color='black' if game['white'] else 'white', plies=length))
    pgn = path.with_suffix('.pgn')
    data = '\n\n'.join(games) + '\n'
    if pgn.exists() and pgn.read_text() != data:
        raise ValueError('Published PGN differs from replay')
    if not pgn.exists():
        pgn.write_text(data)
    return dict(**summary, games=len(games), conversions=wins,
                log_sha256=digest(path), pgn_sha256=digest(pgn))


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('log', type=Path)
    parser.add_argument('--play', nargs=2, type=Path, metavar=('CANDIDATE', 'REFERENCE'))
    args = parser.parse_args()
    diagrams = list(positions())
    if len(diagrams) != 20:
        raise ValueError('Archived sources changed')
    if args.play:
        run(args.log, args.play, diagrams)
    print(json.dumps(audit(args.log, diagrams), indent=2))
