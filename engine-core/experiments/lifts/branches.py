"""Compare the first divergent move of every reference pair, preserving both histories."""
from contextlib import ExitStack
from pathlib import Path
from statistics import median
import json
import sys

import chess.engine
import chess.pgn

from validate import check
from review_lifts import HERE, EXP, read, configure, digest, search


def require(condition):
    if not condition:
        raise ValueError("Opening history or variation changed")


def positions():
    prev = read(HERE/'choices.json')['choices']
    sources = read(HERE/'sources.json')
    require(len(sources) == 26 and len(prev) == 184)
    current = read(HERE/'matches.json')['lift-external']
    sources.append(dict(pgn='lifts/lift-external.pgn', digest=current['pgn_sha256'],
                        pairs=current['opening_pairs']))
    seen = set()
    for entry in sources:
        path = EXP/entry['pgn']
        require(digest(path) == entry['digest'])
        with path.open() as f:
            for _ in range(entry['pairs']):
                games = [chess.pgn.read_game(f) for _ in range(2)]
                require(all(g and not g.errors for g in games))
                games.sort(key=lambda g: g.headers['Black'].startswith('gma-engine-'))
                for i, g in enumerate(games):
                    require(g.headers[['White','Black'][i]].startswith('gma-engine-')
                            and g.headers[['Black','White'][i]].startswith('Stockfish 19')
                            and g.headers['Round'] == games[0].headers['Round'])
                board = chess.Board()
                for a, b in zip(*(g.mainline_moves() for g in games)):
                    if a != b:
                        break
                    board.push(a)
                    if board.ply() == 16:
                        key = tuple(board.fen().split()[:4])
                        require(key not in seen)
                        seen.add(key)
                else:
                    raise ValueError("Games did not diverge")
                require(board.ply() >= 16)
                cf, sf = (a,b) if board.turn else (b,a)
                item = dict(source=entry['pgn'],round=int(games[0].headers['Round']),
                            ply=board.ply()+1,fen=board.fen(),Crownforge=cf.uci(),Stockfish=sf.uci())
                if len(seen) <= len(prev):
                    require(item == prev[len(seen)-1])
                yield board, item
            require(chess.pgn.read_game(f) is None)
    require(len(seen) == 192)


def candidates(rows):
    return sorted(range(len(rows)),key=lambda i:-rows[i]['gap'])[:10]


def forced(sf, b, item, limit):
    return [search(sf, b, limit, b.san(b.parse_uci(item[tag]))) for tag in ('Crownforge','Stockfish')]


def gap(lines):
    return lines[1]['score'] - lines[0]['score']


def collect(paths):
    ids = read(HERE/'screen.json')['engines']
    require(list(map(digest,paths)) == ids)
    cases = list(positions())
    rows = []
    with ExitStack() as stack:
        default, trial, sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(
            str(p.resolve()), timeout=120)) for p in paths]
        require(configure(sf,True) == read(HERE/'matches.json')['lift-external']['reference'])
        configure(default)
        configure(trial)
        for b,item in cases:
            lines = forced(sf,b,item,32000)
            rows.append(dict(pair=item,choices=lines,gap=gap(lines)))
        for i in candidates(rows):
            b, item = cases[i]
            lines = forced(sf,b,item,320000)
            probes = [[search(engine,b,n) for n in (150000,600000)] for engine in (default,trial)]
            rows[i]['review'] = dict(choices=lines,gap=gap(lines),probes=probes)
    return dict(engines=ids,rows=rows)


def validate(data):
    require(data['engines'] == read(HERE/'screen.json')['engines'])
    rows = data['rows']
    top = candidates(rows)
    groups = dict(all=[],into_half=[],other=[])
    reviewed = []
    for i,((b,item),row) in enumerate(zip(positions(),rows,strict=True)):
        require(row['pair'] == item and ('review' in row) == (i in top))
        names = [b.san(b.parse_uci(item[k])) for k in ('Crownforge','Stockfish')]
        for r,n in [(row,32000)]+([(row['review'],320000)] if i in top else []):
            require(r['gap'] == gap(r['choices']))
            for name,line in zip(names,r['choices'],strict=True):
                check(b,line,n)
                require(name == line['choice'])
        dest = b.parse_uci(item['Crownforge']).to_square
        into = chess.square_rank(dest if b.turn else dest ^ 56) >= 4
        groups['all'].append(row['gap'])
        groups['into_half' if into else 'other'].append(row['gap'])
        if i in top:
            r = row['review']
            require(len(r['probes']) == 2)
            for probe in r['probes']:
                for line,n in zip(probe,[150000,600000],strict=True):
                    check(b,line,n)
            reviewed.append(dict(index=i,round=item['round'],ply=item['ply'],moves=names,
                                 screen=row['gap'],repeat=r['gap'],
                                 default=[x['choice'] for x in r['probes'][0]],
                                 trial=[x['choice'] for x in r['probes'][1]]))
    totals = {k:dict(pairs=len(v),median_cp=median(v),at_least_50=sum(x>=50 for x in v),
                     reference_higher=sum(x>0 for x in v),equal=sum(x==0 for x in v))
              for k,v in groups.items()}
    return dict(totals=totals,reviewed=sorted(reviewed,key=lambda r:-r['screen']))


if __name__ == '__main__':
    if sys.argv[1:] == ['--audit']:
        result = validate(read(HERE/'branches.json'))
    else:
        result = collect(list(map(Path,sys.argv[1:])))
    print(json.dumps(result,indent=2), flush=True)
    if 'rows' in result:
        validate(result)
