"""Examine the two recorded responses that reported zero nodes. No new games."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn
from review import ROOT, configure, digest, search


def run(folder, reference):
    tag = 'horizon-external'
    pgn = ROOT / f'{tag}.pgn'
    record = json.loads((ROOT/'matches.json').read_text())[tag]
    raw = ROOT / f'{tag}.jsonl'
    player = folder/'trial-uci'
    if (record['hashes'] != [digest(player), digest(reference)] or record['log_sha256'] != digest(raw)
            or record['pgn_sha256'] != digest(pgn)):
        raise ValueError('Different inputs')
    rows = []
    pairs = [json.loads(line) for line in raw.read_text().splitlines()[1:-1]]
    with ExitStack() as stack:
        trial, ref = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=90))
                      for p in [player, reference]]
        configure(trial)
        if configure(ref, True) != record['reference']:
            raise ValueError('Different settings')
        stream = stack.enter_context(pgn.open())
        for pair in pairs:
            for game in pair['games']:
                item = chess.pgn.read_game(stream)
                if item.errors or int(item.headers['Round']) != pair['index']+1:
                    raise ValueError('Mismatched game')
                b = item.board()
                for i, move in enumerate(item.mainline_moves()):
                    j = i - 16
                    if j >= 0 and i % 2 == game['white'] and game['search'][j] == [0, 0]:
                        played = b.san(move)
                        if move.uci() != game['moves'].split()[j]:
                            raise ValueError('Changed move')
                        retries = [search(trial, b, limit) for limit in (1, 32, 512, 12000, 120000)]
                        best = search(ref, b, 440000)
                        names = dict.fromkeys([played, best['choice'], *(r['choice'] for r in retries)])
                        forced = {m: search(ref, b, 440000, m) for m in names}
                        rows.append(dict(round=pair['index']+1, ply=i+1, elapsed=game['elapsed_ms'][0][j//2],
                                         fen=b.fen(), legal=b.legal_moves.count(), played=played,
                                         retries=retries, reference=best, forced=forced))
                    b.push(move)
    if len(rows) != record['zero_nodes'][0] or len(rows) != record['zero_depth'][0]:
        raise ValueError('Unexpected anomaly count')
    return dict(hashes=record['hashes'], pgn=record['pgn_sha256'], cases=rows)


if __name__ == '__main__':
    print(json.dumps(run(*map(Path, sys.argv[1:])), indent=2))
