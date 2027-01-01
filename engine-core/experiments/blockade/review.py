"""Recheck the decisions on the new 20k line and the eight changed archived moves."""
from pathlib import Path
import json
import sys
import chess.engine

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'opening_decisions'))
from diagnose import STOCKFISH, configure, digest


def score(engine, board, move=None):
    r = engine.analyse(board, chess.engine.Limit(nodes=1_000_000), game=object(),
                       root_moves=[move] if move else None)
    if move and r['pv'][0] != move:
        raise ValueError('Forced move mismatch')
    value = r['score'].relative
    return dict(move=board.san(r['pv'][0]), cp=value.score(), mate=value.mate(),
                pv=board.variation_san(r['pv'][:10]))


if __name__ == '__main__':
    sf = Path(sys.argv[1]).resolve()
    if digest(sf) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    line = json.loads((HERE / 'retry.json').read_text())['games'][1]
    archive = json.loads((HERE / 'archive.json').read_text())
    board = chess.Board('5rk1/2b2b1p/2p5/p4p2/8/2P1B2P/3N1PP1/4R1K1 w - - 0 24')
    decisions, changes = [], []
    with chess.engine.SimpleEngine.popen_uci(str(sf)) as engine:
        configure(engine, True)
        for token in line['moves'].split()[:12]:
            move = board.parse_uci(token)
            if board.turn:
                row = dict(fen=board.fen(), best=score(engine, board), played=score(engine, board, move))
                if not decisions:
                    row['prior'] = score(engine, board, board.parse_san('Bd4'))
                decisions.append(row)
            board.push(move)
        for i, row in enumerate(archive['positions'], 1):
            if row['prior'] == row['trial']:
                continue
            board = chess.Board(row['fen'])
            changes.append(dict(index=i, **{k: score(engine, board, board.parse_san(row[k]))
                                            for k in ['prior', 'trial']}))
    print(json.dumps(dict(nodes=1000000, sha256=STOCKFISH, decisions=decisions, changes=changes), indent=2))
