"""Review early decisions from all sixteen timed games with the original history."""
from pathlib import Path
from contextlib import ExitStack
import chess.engine
import chess.pgn
import sys
import json
from verify import check, schedule, hashes, require, digest, record, here
from review import scan, analyze, configure


def diagnose(sf,cf,first,game,raw):
    diagnosis = scan(sf,game)
    b = game.board()
    ply = diagnosis['selected']['ply']
    for m in game.mainline_moves():
        if b.ply()+1==ply:
            break
        b.push(m)
    require(not game.errors and b.fen()==diagnosis['fen'] and b.san(m)==diagnosis['selected']['played'])
    budget,depth = raw['search'][ply-17]
    require(budget>0 and depth>0)
    diagnosis.update(budget=budget,depth=depth)
    other = {}
    for key,engine,n in [('replay',cf,budget),('firstpass',first,budget),('longer',cf,10*budget)]:
        r=analyze(engine,b,n)
        require(0<r['nodes']<=n)
        if r['san'] not in diagnosis['forced']:
            diagnosis['forced'][r['san']]=analyze(sf,b,600000,b.parse_uci(r['move']))
        r['gap']=diagnosis['forced'][diagnosis['free']['san']]['score']-diagnosis['forced'][r['san']]['score']
        other[key]=r
    diagnosis['retry']=other
    return diagnosis


if __name__=='__main__':
    with ExitStack() as group:
        engines=[]
        for label,path in zip(['reference','evasions','firstpass'],map(Path,sys.argv[1:]),strict=True):
            require(digest(path)==hashes[label])
            engines.append(group.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120)))
        require(configure(engines[0],True)==check(*schedule[1])['reference'])
        rows = list(map(json.loads,(here/'evasions-external.jsonl').read_text().splitlines()))[1:-1]
        results=[]
        with (here/'evasions-external.pgn').open() as src:
            for pair in rows:
                for raw in pair['games']:
                    row = diagnose(*engines,chess.pgn.read_game(src),raw)
                    results.append(row)
                    print(row['round'],row['side'],row['selected']['played'],row['free']['san'],row['gap'],
                          [r['gap'] for r in row['retry'].values()],flush=True)
            require(len(results)==16 and not chess.pgn.read_game(src))
        record(here/'diagnosis.json',results)
