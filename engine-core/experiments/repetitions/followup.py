"""Check the remaining short mates and the sharpest evaluation swing in round 74."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys

import chess.engine
import chess.pgn

from recheck import HERE, configure, digest, search


def review(control, trial, reference):
    paths = [control, trial, reference]
    hashes = [digest(f) for f in paths]
    if hashes != json.loads((HERE/'screen.json').read_text())['engines']:
        raise ValueError('Unexpected builds')
    match = json.loads((HERE/'matches.json').read_text())['visit-external']
    source = HERE/'visit-external.pgn'
    if digest(source) != match['pgn_sha256']:
        raise ValueError('PGN changed')
    pairs = list(map(json.loads, (HERE/'visit-external.jsonl').read_text().splitlines()))[1:-1]
    targets = {(74,0): [35,51,52,57], (78,1): [80], (79,0): [73]}
    results = []
    with ExitStack() as stack, source.open() as f:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                   for p in paths]
        for p in players[:2]:
            configure(p)
        ref = players[-1]
        if configure(ref, True) != match['reference']:
            raise ValueError('Reference settings')
        while game := chess.pgn.read_game(f):
            number = int(game.headers['Round'])
            white = int(not game.headers['White'].startswith('gma-engine-'))
            if (number, white) not in targets:
                continue
            requested = targets.pop((number,white))
            pair, = [p for p in pairs if p['index'] == number-1]
            log, = [g for g in pair['games'] if g['white'] == white]
            b = game.board()
            for i,m in enumerate(game.mainline_moves(),1):
                if i in requested:
                    recorded, depth = log['search'][i-17]
                    answers = []
                    if b.turn == (white == 0):
                        for nodes in (150000, 600000):
                            answers.append([search(engine,b,nodes) for engine in players[:2]])
                    best = search(ref,b,1600000)
                    moves = {b.san(m),best['choice']}
                    moves.update(a['choice'] for row in answers for a in row)
                    if number != 74:
                        moves = {b.san(move) for move in b.legal_moves}
                    forced = {}
                    earlier = json.loads((HERE/'bishops.json').read_text())['detailed']
                    for name in sorted(moves):
                        if number == 74 and i == 35:
                            cached = [a for a in earlier['18']['forced'] if a['choice'] == name]
                            if cached:
                                forced[name] = cached[0]
                                continue
                        forced[name] = search(ref,b,400000 if number != 74 else 1600000,name)
                    results.append(dict(round=number, ply=i, fen=b.fen(), played=b.san(m),
                                        nodes=recorded, depth=depth, answers=answers,
                                        reference=best, forced=forced))
                b.push(m)
    if targets or len(results) != 6:
        raise ValueError('Missing position')
    return dict(source=digest(source), builds=hashes, checks=results)


if __name__ == '__main__':
    print(json.dumps(review(*map(Path,sys.argv[1:])), indent=2))
