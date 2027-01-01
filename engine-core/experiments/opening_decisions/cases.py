"""Root selection and deterministic sampling for the back rank trial."""
from contextlib import ExitStack
from argparse import ArgumentParser
import json
import random
import sys

import chess
import chess.engine
import chess.pgn
from diagnose import CORE, HERE, Path, STOCKFISH, analyze, configure, digest

sys.path.insert(0, str(HERE.parent / 'conversion'))
from compare import compare
from verify import signature


def applies(board):
    if board.queens:
        return False
    minors = board.knights | board.bishops
    for color, rank in [(chess.WHITE, chess.BB_RANK_1), (chess.BLACK, chess.BB_RANK_8)]:
        us = board.occupied_co[color] & rank
        them = board.occupied_co[not color]
        if us & board.kings and us & minors and them & board.rooks and them & minors:
            return True
    return False


def examples(selector=applies):
    def key(fen):
        return ' '.join(fen.split()[:4])
    seen = {key(r[1]) for r in json.loads((CORE.parent / 'assets/problems.json').read_text())}
    for row in map(json.loads, (HERE / 'losses.jsonl').read_text().splitlines()):
        seen.update(key(r['fen']) for r in row['checks'])
    positions = []
    for path in sorted(HERE.parent.glob('*/*external.pgn')):
        with path.open() as stream:
            number = 0
            while game := chess.pgn.read_game(stream):
                number += 1
                if game.errors:
                    raise ValueError('Invalid source game')
                if not any(game.headers[s].startswith('Stockfish 19') for s in ['White', 'Black']):
                    continue
                board = game.board()
                for move in game.mainline_moves():
                    board.push(move)
                    if not selector(board) or board.legal_moves.count() < 2:
                        continue
                    k = key(board.fen())
                    if k not in seen:
                        seen.add(k)
                        positions.append(dict(source=str(path.relative_to(CORE)), game=number,
                                              ply=len(board.move_stack), fen=board.fen()))
                    break
    random.Random(317).shuffle(positions)
    return positions[:100]


def sample(paths, ref, nodes, selector=applies):
    if digest(ref) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    rows = examples(selector)
    changed = 0
    with ExitStack() as stack:
        a, b, sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                    for p in [*paths, ref]]
        settings = configure(sf, True)
        for row in rows:
            board = chess.Board(row['fen'])
            before, after = [signature(e, board, nodes) for e in (a, b)]
            changed += int(before != after)
            for label, response in [('prior', before), ('trial', after)]:
                row[label] = board.san(response[0])
                if before[0] != after[0]:
                    cp, pv = analyze(sf, board, 300_000, response[0])
                    row[label + '_cp'] = cp
                    row[label + '_line'] = board.variation_san(pv[:8])
    different = [x for x in rows if 'prior_cp' in x]
    return dict(sha256=[digest(p) for p in [*paths, ref]], nodes=nodes, reference=settings,
                count=len(rows), signatures_changed=changed, different_moves=len(different),
                positions=rows)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs=2, type=Path)
    parser.add_argument('--nodes', type=int, default=20_000)
    parser.add_argument('--archives', type=Path, help='Stockfish executable for historical positions')
    args = parser.parse_args()
    if args.archives:
        result = sample(args.paths, args.archives, args.nodes)
    else:
        result = compare(args.paths, args.nodes, selector=applies, subset='back_rank')
        if (result['other']['count'] != 1258 or result['back_rank']['count'] != 21
                or result['other']['signatures_changed']):
            raise ValueError('Isolation or sample mismatch')
    print(json.dumps(result, indent=2))
