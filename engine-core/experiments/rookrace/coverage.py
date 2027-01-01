"""Measure exposure over real moves only. This is not search-node instrumentation."""
from pathlib import Path
from collections import Counter
import json
import sys
import chess.pgn
from materialize import digest, require


def target(b):
    if b.occupied.bit_count() != 4 or not b.pawns or not b.rooks:
        return False
    return bool(b.pawns & b.occupied_co[0]) != bool(b.rooks & b.occupied_co[0])


def summarize(folder):
    data = json.loads((folder / 'matches.json').read_text())
    out = {}
    for tag, entry in data.items():
        p = folder / (tag + '.pgn')
        path = p.with_suffix('.jsonl')
        require(digest(p) == entry['pgn_sha256'] and digest(path) == entry['log_sha256'])
        matches = list(map(json.loads, path.read_text().splitlines()))[1:-1]
        require(len(matches) == entry['opening_pairs'])
        games, reached, turns = 0, [], 0
        twin = Counter()
        with p.open() as stream:
            for pair in matches:
                lines = []
                for log in pair['games']:
                    g = chess.pgn.read_game(stream)
                    require(not g.errors and g.headers['Round'] == str(pair['index'] + 1))
                    games += 1
                    b = g.board()
                    seq = list(g.mainline_moves())
                    require([m.uci() for m in seq[16:]] == log['moves'].split())
                    lines.append(seq)
                    flagged = False
                    for ply, m in enumerate(seq, 1):
                        if ply > 16 and target(b):
                            turns += 1
                            if not flagged:
                                reached.append(dict(game=games, ply=ply, fen=b.fen()))
                                flagged = True
                        b.push(m)
                a, z = lines
                if a == z:
                    twin['same'] += 1
                else:
                    twin['different'] += 1
            require(chess.pgn.read_game(stream) is None)
        require(games == 2 * entry['opening_pairs'])
        out[tag] = dict(games=games, positions=turns, first=reached, pairs=twin)
    return out


if __name__ == '__main__':
    print(json.dumps(summarize(Path(sys.argv[1])), indent=2))
