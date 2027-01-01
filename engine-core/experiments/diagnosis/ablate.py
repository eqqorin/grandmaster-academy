"""Check one native switch at a time with the original history and node count."""
import os,sys,json,chess.engine
from contextlib import ExitStack
from pathlib import Path
from trace import tasks,here,ids,require,digest,analyze,proof,configure
modes={'release':0,'full_root':1,'no_reductions':2,'no_trim':4,'no_reverse':8,'no_null':16,'allow_sacrifices':32,'all_off':62}

def run(probe,sf):
    previous=here.parent/'exchanges'
    games=tasks(previous,['direct-external','direct-longer'])
    trials=json.loads((previous/'losses.json').read_text())
    require(digest(sf)==ids['reference'])
    with ExitStack() as stack:
        ref=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(sf.resolve()),timeout=180))
        require(configure(ref,True)==proof)
        engines={key:stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(probe.resolve()),timeout=120,
                      env=dict(os.environ,CF_PROBE=str(flag)))) for key,flag in modes.items()}
        for (_,i,ms,opening,g),trial in zip(games,trials,strict=True):
            b=chess.Board()
            for token in (opening+' '+g['moves']).split()[:trial['selected']['ply']-1]:
                b.push_uci(token)
            require(b.fen()==trial['fen'] and i==trial['round'])
            results={}
            scores={}
            for name,engine in engines.items():
                choice=analyze(engine,b,trial['budget'])
                if name=='release':
                    require(choice==trial['choices'][0])
                results[name]=[choice['move'],choice['depth'],choice['score']]
                if choice['move'] not in scores:
                    scores[choice['move']]=analyze(ref,b,200000,b.parse_uci(choice['move']))
            yield dict(round=i,side=trial['side'],fen=b.fen(),nodes=trial['budget'],picks=results,scores=scores)

if __name__=='__main__':
    for row in run(*map(Path,sys.argv[1:])):
        print(json.dumps(row,separators=(',',':')),flush=True)
