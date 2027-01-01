"""Compare the diagram 19 decision with and without the two reversible moves."""
from argparse import ArgumentParser
import json
from pathlib import Path

import chess
import chess.engine

from decisions import HERE, NODES, digest


def history():
    row, = [r for r in map(json.loads, (HERE / 'divergence.jsonl').read_text().splitlines())
            if r['diagram'] == 19]
    pair, = [r for r in map(json.loads, (HERE / 'matched.jsonl').read_text().splitlines())
             if r.get('index') == 18 and r['version'] == 'prior']
    game, = [g for g in pair['games'] if not g['white']]
    b = chess.Board(pair['start']['fen'])
    for token in game['moves'].split()[:row['ply'] - 1]:
        b.push_uci(token)
    if b.fen() != row['fen'] or b.halfmove_clock != 2:
        raise ValueError('Unexpected diagram')
    return b


def inspect(binaries):
    b = history()
    positions = [('fen', chess.Board(b.fen())), ('reversible', b.copy(stack=2)), ('full', b)]
    rows = []
    for name, path in zip(['prior', 'first', 'guarded'], binaries, strict=True):
        with chess.engine.SimpleEngine.popen_uci(str(path.resolve())) as engine:
            trials = {}
            for label, pos in positions:
                reply = engine.play(pos, chess.engine.Limit(nodes=NODES), game=object(),
                                    info=chess.engine.INFO_ALL)
                trials[label] = dict(move=pos.san(reply.move), depth=reply.info['depth'],
                                     nodes=reply.info['nodes'], pv=pos.variation_san(reply.info['pv']))
            if trials['reversible'] != trials['full']:
                raise ValueError('Two reversible moves should reproduce full game history')
            rows.append(dict(version=name, sha256=digest(path), **trials))
    return dict(fen=b.fen(), from_fen=positions[1][1].root().fen(),
                moves=[m.uci() for m in b.move_stack[-2:]], results=rows)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('binary', type=Path, nargs=3, help='Prior, first trial, guarded')
    args = parser.parse_args()
    print(json.dumps(inspect(args.binary), indent=2))
