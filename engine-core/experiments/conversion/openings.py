"""Compare the first sixteen website decisions in each normal-start game."""
from contextlib import ExitStack
from pathlib import Path
import chess.engine
import chess.pgn
import sys
import json
from verify import hashes, require, here, digest
sys.path.insert(0,str(here.parent/'initiative/longer'))
from opening import scan, configure

if __name__=='__main__':
    logs=[json.loads(r)['game'] for r in (here/'start.jsonl').read_text().splitlines()]
    with ExitStack() as stack, (here/'start.pgn').open() as src:
        engines={}
        for name,path in zip(['reference','history','pressure'], map(Path,sys.argv[1:]),strict=True):
            require(digest(path)==hashes[name])
            engine=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120))
            if name=='reference':
                sf=engine
                require(configure(sf,True)==json.loads((here.parent/'twopawns/verified.json').read_text())['reference'])
            else:
                engines['release' if name=='history' else name]=engine
        results=[scan(sf,chess.pgn.read_game(src),side,log,engines) for side,log in zip([True,False],logs,strict=True)]
        print(json.dumps(results,indent=2))
