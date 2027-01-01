"""Compare early decisions from both games from the normal start with deeper searches."""
from pathlib import Path
import json
import sys
import chess.engine
import chess.pgn
from start import here, require, digest, configure
sys.path.insert(0,str(here.parent))
from review import analyze

def scan(sf, game, side, log, engines):
    board=game.board()
    rows=[]
    states=[]
    for mv in game.mainline_moves():
        if board.turn==side:
            free=analyze(sf,board,120000)
            forced=analyze(sf,board,120000,mv) if mv.uci()!=free['move'] else free
            rows.append(dict(ply=board.ply()+1,played=board.san(mv),choice=free['san'],
                             estimated_loss=free['score']-forced['score']))
            states.append((board.copy(),mv))
            if len(rows)==16: break
        board.push(mv)
    idx=max(range(len(rows)), key=lambda k:rows[k]['estimated_loss'])
    b,mv=states[idx]
    nodes,depth=log['search'][b.ply()]
    retry={}
    options={mv,b.parse_san(rows[idx]['choice'])}
    for name, engine in engines.items():
        line=analyze(engine,b,nodes)
        if name=='release':
            require(line['move']==mv.uci())
        retry[name]=line
        options.add(b.parse_uci(line['move']))
    deeper=analyze(engines['release'],b,2400000)
    preferred=analyze(sf,b,1000000)
    options.update((b.parse_uci(deeper['move']),b.parse_uci(preferred['move'])))
    checked={b.san(m):analyze(sf,b,1000000,m) for m in sorted(options,key=lambda m:m.uci())}
    return dict(side=chess.COLOR_NAMES[side],screen=rows,selected=rows[idx],fen=b.fen(),nodes=nodes,
                depth=depth,reference=preferred,forced=checked,retry=retry,deeper=deeper)

if __name__=='__main__':
    from contextlib import ExitStack
    hashes=json.loads((here.parent/'builds.json').read_text())
    logs=[json.loads(r)['game'] for r in (here/'start.jsonl').read_text().splitlines()]
    with ExitStack() as stack, (here/'start.pgn').open() as src:
        engines={}
        for name,path in zip(['reference','release','initiative-parent'], map(Path,sys.argv[1:]),strict=True):
            require(digest(path)==hashes[name])
            engine=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120))
            if name=='reference':
                sf=engine
                require(configure(sf,True)==json.loads((here.parent/'verified.json').read_text())['reference'])
            else:
                engines[name]=engine
        results=[scan(sf,chess.pgn.read_game(src),side,log,engines) for side,log in zip([True,False],logs)]
        print(json.dumps(results,indent=2))
