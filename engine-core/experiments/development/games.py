"""Unseeded timed games and independent replays with their original history."""
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'queen_forks'))
from replays import STOCKFISH, digest, normal, position, run


if __name__ == '__main__':
    exe, sf = map(Path, sys.argv[1:3])
    group = sys.argv[3]
    if digest(sf) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    if group == 'normal':
        records, games, settings = normal(exe, sf)
    elif group == 'endings':
        previous = json.loads((HERE.parent/'queen_forks/line.json').read_text())
        games, records = [], []
        for i,(index,ply) in enumerate([(6,90),(2,94)]):
            b = position(index, ply)
            prior = next(g for g in previous['games'] if g['source'] == [index,ply]
                         and g['budget'] == 20000 and g['version'] == 'trial')
            g, pgn, settings = run((i+1,[index,ply],b,20000,'trial',exe,sf,prior['first']))
            if g['moves'] != prior['moves'] or g['score'] != 1:
                raise ValueError('Endgame conversion changed')
            games.append(g)
            records.append(pgn)
    else:
        raise ValueError('Expected normal or endings')
    report = dict(sha256=[digest(exe), STOCKFISH], games=games, settings=settings)
    (HERE / (group+'.json')).write_text(json.dumps(report, separators=(',',':'))+'\n')
    (HERE / (group+'.pgn')).write_text('\n\n'.join(records)+'\n')
