"""Audit actual two-square pawn pushes found in the source games."""
from collections import defaultdict
import json
import sys
from pathlib import Path
import chess.pgn
from sample import CORE, HERE, group, board


def recover(pool):
    selected = json.loads((HERE/'positions.json').read_text())
    banned = {(r['source'],r['game']) for r in selected}
    seen = {tuple(r['moves'].split()[:14]) for r in selected}
    pending = defaultdict(lambda:defaultdict(list))
    for r in pool:
        if ((r['source'],r['game']) not in banned and 'A' in r['features']
                and tuple(r['moves'].split()[:14]) not in seen):
            pending[r['source']][r['game']].append(r)
    rows = []
    for path, games in sorted(pending.items()):
        with (CORE/path).open() as stream:
            for i in range(1,max(games)+1):
                g = chess.pgn.read_game(stream)
                if i not in games:
                    continue
                moves = [m.uci() for m in g.mainline_moves()]
                for r in games[i]:
                    prefix = r['moves'].split()
                    if moves[len(prefix):len(prefix)+1] != [r['move']]:
                        continue
                    if moves[:len(prefix)]!=prefix:
                        raise ValueError('Mismatched history')
                    label = group(board(r))
                    if label:
                        rows.append(dict(r,group=label))
    return rows


if __name__=='__main__':
    rows = recover(json.loads(Path(sys.argv[1]).read_text()))
    print(len(rows),'played advances')
    (HERE/'played.json').write_text(json.dumps(rows,separators=(',',':'))+'\n')
