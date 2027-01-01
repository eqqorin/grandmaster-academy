"""Play both builds from every changed first move, including all prior plies."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys
import chess
from matches import HERE, STOCKFISH, digest, run

if __name__ == '__main__':
    parent, candidate, ref = map(Path, sys.argv[1:])
    hashes = list(map(digest, [parent, candidate, ref]))
    archive = json.loads((HERE / 'archive.json').read_text())
    if hashes != archive['sha256'] or hashes[-1] != STOCKFISH:
        raise ValueError('Mismatched engines')
    jobs = []
    for group, cases in archive['groups'].items():
        for i, row in enumerate(cases):
            if row['prior']['move'] == row['trial']['move']:
                continue
            b = chess.Board()
            for token in row['moves'].split():
                b.push_uci(token)
            if b.fen() != row['fen'] or b.is_game_over() or b.is_repetition(3):
                raise ValueError('Wrong position')
            for label, exe in [('prior', parent), ('trial', candidate)]:
                jobs.append((len(jobs)+1, [group,i], b.copy(), 20000, label, exe, ref, row[label]['san']))
    with ThreadPoolExecutor(3) as pool:
        data = list(pool.map(run, jobs))
    report = dict(sha256=hashes, games=[g for g,_,_ in data], settings=archive['reference'])
    (HERE / 'changes.pgn').write_text('\n\n'.join(p for _,p,_ in data)+'\n')
    (HERE / 'changes.json').write_text(json.dumps(report, separators=(',',':'))+'\n')
