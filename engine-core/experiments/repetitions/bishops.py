"""Review every post-book White decision and the best apparent opportunities."""
from contextlib import ExitStack
from hashlib import sha256
import json
from pathlib import Path
import sys

import chess.engine

from recheck import HERE, configure, digest, search

PAIR = 'fea52d0c87ca6a021d5544d00cd13791180dc7f9e3a75298822523a519f2f1c5'


def review(source, control, trial, reference):
    raw = source.read_bytes().splitlines(keepends=True)[2]
    if sha256(raw).hexdigest() != PAIR:
        raise ValueError('Pair 74')
    pair = json.loads(raw)
    game, = [g for g in pair['games'] if g['white'] == 0]
    if game['score'] != 0.5 or game['termination'] != 'FIFTY_MOVES':
        raise ValueError('Draw condition')
    paths = [control, trial, reference]
    hashes = [digest(p) for p in paths]
    if hashes != json.loads((HERE/'screen.json').read_text())['engines']:
        raise ValueError('Different builds')
    expected = json.loads((HERE.parent/'incursion/verified.json').read_text())['reference']
    b = chess.Board()
    for m in pair['opening'].split():
        b.push_uci(m)
    samples, positions, reviews = [], {}, {}
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                   for p in paths]
        for engine in players[:2]:
            configure(engine)
        ref = players[-1]
        if configure(ref, True) != expected:
            raise ValueError('Different reference')
        for i, m in enumerate(game['moves'].split()):
            if b.outcome() or b.is_repetition(3) or b.is_fifty_moves():
                raise ValueError('Played past terminal position')
            if b.turn == chess.WHITE:
                move = b.fullmove_number
                positions[move] = b.copy()
                original = b.san(b.parse_uci(m))
                nodes, depth = game['search'][i]
                if min(nodes, depth) <= 0:
                    raise ValueError('Interrupted before search')
                decisions = [search(p, b, nodes) for p in players[:2]]
                probe = search(ref, b, 60000)
                samples.append(dict(move=move, played=original, budget=nodes,
                                    control=decisions[0]['choice'], trial=decisions[1]['choice'],
                                    reference=probe['choice'], score=probe['score']))
            b.push_uci(m)
        if len(samples) != 98 or b.ply() != 212 or not b.is_fifty_moves():
            raise ValueError('Game length or finish')
        best = sorted(samples, key=lambda row: -row['score'])[:3]
        # Include the offered exchange, capture on e5 and passed pawn push.
        selected = {row['move'] for row in best} | {18, 19, 27}
        for row in samples:
            n = row['move']
            if n in selected:
                pos = positions[n]
                optimum = search(ref, pos, 1200000)
                options = {row[k] for k in ('played', 'control', 'trial', 'reference')}
                options.add(optimum['choice'])
                reviews[n] = dict(fen=pos.fen(), search=optimum,
                                  forced=[search(ref, pos, 1200000, m) for m in sorted(options)])
    return dict(pair=PAIR, builds=hashes, final=b.fen(), samples=samples, detailed=reviews)


if __name__ == '__main__':
    print(json.dumps(review(*map(Path, sys.argv[1:])), indent=2))
