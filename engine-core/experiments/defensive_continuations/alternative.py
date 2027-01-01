"""Force the suggested g3 to distinguish move choice from game outcome."""
import json
from pathlib import Path
import sys
from probe import HERE, STOCKFISH, configure, check, digest, start
from replay import play, record, validate_search
from contextlib import ExitStack
import chess.engine

if __name__ == '__main__':
    parent, candidate, ref = map(Path, sys.argv[1:])
    hashes = list(map(digest, [parent, candidate, ref]))
    if hashes != json.loads((HERE / 'line.json').read_text())['sha256'] or hashes[-1] != STOCKFISH:
        raise ValueError('Mismatched engines')
    b = start(54)
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve()), timeout=120) as sf:
        settings = configure(sf, True)
        comparison = dict(fen=b.fen(), forced=[check(sf, b, b.parse_san(m)) for m in ['Rb7','Ra1']])
    # The first side to move is now Stockfish. Retain both the extra ply and its history.
    board = start(48)
    board.push_san('g3')
    data, records = [], []
    for i, (label, path) in enumerate([('prior', parent), ('trial', candidate)], 1):
        with ExitStack() as stack:
            engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=120))
                       for p in (path, ref)]
            configure(engines[0])
            configure(engines[1], True)
            result = play(engines, board, 0, chess.engine.Limit(nodes=20000))
        validate_search(dict(result, white=1), len(result['moves'].split()))
        records.append(record(board, i, label, result))
        data.append(dict(source=49, fen=board.fen(), version=label, budget=20000, **result))
        print(label, result['score'], result['termination'], flush=True)
    report = dict(sha256=hashes, games=data, settings=settings, comparison=comparison)
    (HERE / 'alternative.pgn').write_text('\n\n'.join(records)+'\n')
    (HERE / 'alternative.json').write_text(json.dumps(report, separators=(',', ':'))+'\n')
