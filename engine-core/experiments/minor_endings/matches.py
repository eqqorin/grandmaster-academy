"""Play the game-history cases and a fresh pair of games from move one."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'defensive_continuations'))
from confirm import normal
from conversion import drawn
from probe import STOCKFISH, digest
from replay import run


def position(ply):
    game = drawn()
    b = game.board()
    for mv in list(game.mainline_moves())[:ply]:
        b.push(mv)
    return b


if __name__ == '__main__':
    parent, candidate, ref = map(Path, sys.argv[1:4])
    hashes = list(map(digest, [parent, candidate, ref]))
    if hashes[-1] != STOCKFISH or hashes[0] == hashes[1]:
        raise ValueError('Wrong reference or identical binaries')
    name = sys.argv[4]
    if name == 'normal':
        records, games, settings = normal(candidate, ref)
        hashes = hashes[1:]
    else:
        if name == 'line':
            cases = [(94,20000), (90,20000), (48,20000), (94,10000), (94,50000)]
        elif name == 'repeat':
            cases = [(94,20000)]
        else:
            raise ValueError('Expected line, normal or repeat')
        jobs = []
        for ply, nodes in cases:
            for label, exe in [('prior', parent), ('trial', candidate)]:
                jobs.append((len(jobs)+1, ply, position(ply), nodes, label, exe, ref, None))
        with ThreadPoolExecutor(2) as pool:
            data = list(pool.map(run, jobs))
        records = [pgn for _,pgn,_ in data]
        games = [game for game,_,_ in data]
        settings = data[0][2]
    (HERE / (name+'.pgn')).write_text('\n\n'.join(records)+'\n')
    report = dict(sha256=hashes, games=games, settings=settings)
    (HERE / (name+'.json')).write_text(json.dumps(report, separators=(',',':'))+'\n')
