"""Select real histories and compare moves with separate reference searches."""
from contextlib import ExitStack
import json
from pathlib import Path
import random
import sys

import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'opening_decisions'))
from cases import CORE, STOCKFISH, analyze, compare, configure, digest, signature


def minors(b):
    return bool(not (b.queens | b.rooks) and b.bishops)


def eligible(b):
    return minors(b) and b.pawns & ((b.occupied_co[chess.WHITE] & 0xffff0000000000)
                                    | (b.occupied_co[chess.BLACK] & 0xffff00))


def samples():
    groups = {'history': [], 'ending': []}
    seen = set()
    for path in sorted(HERE.parent.glob('*/*external.pgn')):
        with path.open() as stream:
            number = 0
            while game := chess.pgn.read_game(stream):
                number += 1
                if game.errors:
                    raise ValueError('Invalid game')
                if not any(game.headers[s].startswith('Stockfish 19') for s in ['White','Black']):
                    continue
                b = game.board()
                found = set()
                for move in game.mainline_moves():
                    if len(found) == 2:
                        break
                    can_repeat = b.halfmove_clock >= 3 and 'history' not in found
                    ending = eligible(b) and 'ending' not in found
                    if (can_repeat or ending) and b.legal_moves.count() >= 2:
                        # Limit history to legal reversible moves while keeping all UCI plies on disk.
                        possible = []
                        if can_repeat:
                            for mv in list(b.legal_moves):
                                if b.is_irreversible(mv):
                                    continue
                                b.push(mv)
                                if b.is_repetition(2) and not b.is_repetition(3):
                                    possible.append(mv.uci())
                                b.pop()
                        group = 'history' if possible else 'ending' if ending else None
                        key = ' '.join(b.fen().split()[:4])
                        if group and key not in seen:
                            found.add(group)
                            seen.add(key)
                            groups[group].append(dict(source=str(path.relative_to(CORE)), game=number,
                                                      ply=b.ply(), fen=b.fen(), returns=possible,
                                                      moves=' '.join(m.uci() for m in b.move_stack)))
                    b.push(move)
    for name, rows in groups.items():
        random.Random(317).shuffle(rows)
        groups[name] = rows[:48]
    return groups


def screen(paths, ref, collection):
    if digest(ref) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    groups = json.loads(collection.read_text())
    with ExitStack() as stack:
        a, b, sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=100))
                    for p in [*paths, ref]]
        settings = configure(sf, True)
        for rows in groups.values():
            for row in rows:
                board = chess.Board()
                for token in row['moves'].split():
                    board.push_uci(token)
                if board.fen() != row['fen']:
                    raise ValueError('Wrong history')
                prior, trial = [signature(e, board, 20000) for e in [a,b]]
                row['changed'] = prior != trial
                for label, response in [('prior', prior), ('trial', trial)]:
                    move = response[0]
                    details = dict(move=move.uci(), san=board.san(move), score=str(response[1].relative))
                    if prior[0] != trial[0]:
                        cp, pv = analyze(sf, board, 300000, move)
                        details.update(reference_cp=cp, line=board.variation_san(pv[:8]))
                    row[label] = details
    return dict(sha256=list(map(digest, [*paths, ref])), nodes=20000, reference=settings, groups=groups)


if __name__ == '__main__':
    if sys.argv[1] == 'samples':
        data = samples()
    else:
        paths = list(map(Path, sys.argv[2:4]))
        if sys.argv[1] == 'archive':
            data = screen(paths, Path(sys.argv[4]), Path(sys.argv[5]))
        else:
            data = compare(paths, int(sys.argv[1]), selector=minors, subset='minor_endings')
            if data['other']['signatures_changed']:
                raise ValueError('Unrelated positions changed without history')
    print(json.dumps(data, indent=2))
