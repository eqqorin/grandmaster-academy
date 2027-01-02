"""Replay complete gauntlet logs and export the verified games as PGN."""
import argparse
import json
from pathlib import Path

import chess
import chess.pgn

from gauntlet import BOOK, digest, suite, summarize


def replay(header, pair, game, opening):
    board = opening.copy()
    white = game['white']
    moves = game['moves'].split()
    for ply, move in enumerate(moves):
        if board.is_game_over() or board.is_fifty_moves() or board.is_repetition(3):
            raise ValueError(f'Play past a terminal position at {ply}')
        board.push_uci(move)
    result = board.outcome()
    if result is None:
        if not (board.is_fifty_moves() or board.is_repetition(3)):
            raise ValueError('No terminal result')
        reason = 'FIFTY_MOVES' if board.is_fifty_moves() else 'THREEFOLD_REPETITION'
        expected, score = '1/2-1/2', 0.5
    else:
        reason = result.termination.name
        expected = result.result()
        score = 0.5 if result.winner is None else int(result.winner == (white == 0))
    if game['termination'] != reason or game['score'] != score:
        raise ValueError('Recorded result disagrees with legal replay')
    labels = [f"{name} ({sha[:12]})" for name, sha in zip(pair['engines'], header['engine_sha256'])]
    pgn = chess.pgn.Game.from_board(board)
    pgn.headers.update(Event='Crownforge research', Round=str(pair['index'] + 1),
                       White=labels[white], Black=labels[1 - white], Result=expected,
                       Termination=reason.lower().replace('_', ' '), OpeningPlies='16')
    if header.get('full_reference'):
        ref = pair.get('reference', {})
        options = ref.get('settings', {})
        if (header.get('nodes') or not header.get('ms') or header.get('jobs') != 1
                or ref.get('name') != pair['engines'][1]
                or not ref.get('name', '').startswith('Stockfish ')
                or options.get('Threads') != 1 or options.get('Skill Level', -1) < 20
                or options.get('UCI_LimitStrength') is not False
                or ref.get('ponder') is not False or not ref.get('network')):
            raise ValueError('Invalid full-strength reference settings')
        pgn.headers.update(ReferenceSkill=str(options['Skill Level']),
                           ReferenceThreads='1', ReferenceLimitStrength='false',
                           ReferenceNetwork=ref['network'], Ponder='false')
    if header['nodes']:
        pgn.headers['NodesPerMove'] = str(header['nodes'])
    else:
        pgn.headers['MoveTimeMs'] = str(header['ms'])
    return str(pgn)


def archive(path, book=BOOK):
    with path.open() as stream:
        header, *pairs, footer = [json.loads(line) for line in stream]
    if header['book_sha256'] != digest(book) or len(pairs) != header['pairs'] or not pairs:
        raise ValueError('Wrong opening suite or incomplete match')
    if footer != {'complete': True, **summarize(pairs)}:
        raise ValueError('Missing or inconsistent summary')
    starts = suite(header['offset'], header['pairs'], book)
    records = []
    for row, (index, opening) in zip(pairs, starts):
        if (row['index'] != index or row['opening'] != ' '.join(m.uci() for m in opening.move_stack)
                or row['engines'] != pairs[0]['engines']
                or row.get('reference') != pairs[0].get('reference')
                or sorted(game['white'] for game in row['games']) != [0, 1]):
            raise ValueError('Incorrect opening, engine or colors')
        for game in row['games']:
            records.append(replay(header, row, game, opening))
    return '\n\n'.join(records) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('log', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--book', type=Path, default=BOOK)
    args = parser.parse_args()
    games = archive(args.log, args.book)
    with args.out.open('x') as stream:
        stream.write(games)
