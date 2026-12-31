"""Recheck the first divergence in every nonidentical internal pair."""
from pathlib import Path
import sys
import json
import chess.engine

from sample import E, digest, configure, search


def review(reference):
    folder = E/'approach'
    src = folder/'approach-default.jsonl'
    hashes = json.loads((folder/'screen.json').read_text())['engines']
    meta = json.loads((folder/'matches.json').read_text())
    if (digest(reference) != hashes[2] or digest(src) != meta['approach-default']['log_sha256']):
        raise ValueError('Changed inputs')
    cases = []
    with chess.engine.SimpleEngine.popen_uci(str(reference.resolve()),timeout=90) as engine:
        if configure(engine,True) != meta['approach-external']['reference']:
            raise ValueError('Wrong reference')
        for pair in list(map(json.loads,src.read_text().splitlines()))[1:-1]:
            first,second = sorted(pair['games'], key=lambda g:g['white'])
            a,b = first['moves'].split(),second['moves'].split()
            if a == b:
                continue
            i = next(i for i, (x,y) in enumerate(zip(a,b)) if x != y)
            board = chess.Board()
            for m in pair['opening'].split() + a[:i]:
                board.push_uci(m)
            trial,default = (a[i],b[i]) if i % 2 == 0 else (b[i],a[i])
            points = first['score'] + second['score']
            budget = 1200000 if points != 1 else 400000
            opts = [board.san(board.parse_uci(m)) for m in (trial,default)]
            forced = [search(engine,board,budget,m) for m in opts]
            record = dict(round=pair['index']+1, ply=i+17, fen=board.fen(), points=points,
                          trial=opts[0], control=opts[1], forced=forced)
            if points != 1:
                record['unrestricted'] = search(engine,board,budget)
                endings = []
                for game in (first,second):
                    child = board.copy()
                    positions = []
                    for m in game['moves'].split()[i:]:
                        child.push_uci(m)
                        if len(child.piece_map()) == 4:
                            positions.append(child.copy())
                    if positions:
                        pos = positions[0]
                        endings.append(dict(white=game['white'], first=pos.fen(),
                                            first_search=search(engine,pos,budget),
                                            last=positions[-1].fen(), turns=len(positions),
                                            termination=game['termination']))
                record['endings'] = endings
            cases.append(record)
    return dict(source=digest(src), reference=digest(reference), comparisons=cases)


if __name__ == '__main__':
    print(json.dumps(review(Path(sys.argv[1])), indent=2))
