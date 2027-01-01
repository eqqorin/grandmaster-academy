"""Produce a replayable upper bound on mate length after either legal king move."""
from collections import Counter
import json
from pathlib import Path
import sys
import chess.engine
import chess.pgn

from corpus import HERE, require, digest, load
from branches_cf import configure


def root():
    data = load(HERE / 'escape.json')
    require(len(data) == 1)
    case = data[0]['case']
    require(case['side'] == 'w' and case['round'] == 143 and case['ply'] == 63)
    with (HERE / 'pawnnet-external.pgn').open() as f:
        while g := chess.pgn.read_game(f):
            if int(g.headers['Round']) == 143 and g.headers['White'].startswith('gma-engine-'):
                require(not g.errors)
                b = g.board()
                for m in list(g.mainline_moves())[:62]:
                    b.push(m)
                require(b.fen() == case['fen'])
                return b
    raise ValueError('Missing game')


def child(b, move):
    after = b.copy()
    after.push_san(move)
    return after


def prove(b, remaining, sf, pv):
    if b.is_checkmate():
        require(b.turn)
        return {}
    require(remaining > 0 and not b.outcome(claim_draw=True))
    if b.turn:
        return {m: prove(child(b, m), remaining - 1, sf, pv[1:] if pv and pv[0] == m else [])
                for m in sorted(b.san(m) for m in b.legal_moves)}
    for m in b.legal_moves:
        if b.gives_check(m) and child(b, b.san(m)).is_checkmate():
            return {b.san(m): {}}
    if not pv:
        for limit in (24000, 240000, 1200000):
            r = sf.analyse(b, chess.engine.Limit(nodes=limit), game=object())
            mate = r['score'].relative.mate()
            if mate and 0 < mate * 2 <= remaining + 1:
                pv = [s for s in b.variation_san(r['pv']).split() if not s.endswith('.')]
                pv[0] = pv[0].split('...')[-1]
                break
    require(pv)
    return {pv[0]: prove(child(b, pv[0]), remaining - 1, sf, pv[1:])}


def collect(ref):
    b = root()
    require(digest(ref) == load(HERE / 'verified.json')['sha256'])
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=120) as sf:
        require(configure(sf, True) == load(HERE / 'verified.json')['reference'])
        proof = {}
        for row in load(HERE / 'escape.json')[0]['forced']:
            pv = [s for s in row['pv'].split() if not s.endswith('.')]
            m = pv[0]
            proof[m] = prove(child(b, m), 2 * (5000 + row['score']) - 1, sf, pv[1:])
        return proof


def verify(proof):
    def check(b, tree, ply, counts):
        if b.is_checkmate():
            require(b.turn and tree == {})
            counts[ply // 2] += 1
            return
        require(not b.outcome(claim_draw=True))
        if b.turn:
            require(set(tree) == {b.san(m) for m in b.legal_moves})
        else:
            require(len(tree) == 1)
        for san, subtree in tree.items():
            require(b.san(b.parse_san(san)) == san)
            check(child(b, san), subtree, ply + 1, counts)
    root_board = root()
    require(set(proof) == {root_board.san(m) for m in root_board.legal_moves} == {'Kc1', 'Kc3'})
    out = {}
    for move, max_moves in [('Kc1', 3), ('Kc3', 5)]:
        counts = Counter()
        check(child(root_board, move), proof[move], 1, counts)
        require(max(counts) <= max_moves)
        out[move] = counts
    return out


if __name__ == '__main__':
    if sys.argv[1] == '--audit':
        result = verify(load(HERE / 'proof.json'))
    else:
        result = collect(Path(sys.argv[1]))
        verify(result)
    print(json.dumps(result, indent=2))
