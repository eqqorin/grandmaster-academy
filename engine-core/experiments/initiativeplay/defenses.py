"""Replay 24 known errors as diagnostics. Keep the original board history and node budget."""
from contextlib import ExitStack
import sys,json,chess.engine
from pathlib import Path
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here.parent/'diagnosis'),str(here.parent/'initiative'),str(here.parents[1]/'scripts')]
from trace import tasks,require
from review import analyze
from gauntlet import configure,digest
ids=json.loads((here/'builds.json').read_text())
base=here.parent/'exchanges'
proof=json.loads((base/'verified.json').read_text())['reference']
with ExitStack() as stack:
    engines={}
    for k,p in zip(['reference','direct','activity','forcing'],sys.argv[1:],strict=True):
        require(digest(Path(p))==ids[k])
        e=stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(Path(p).resolve()),timeout=120))
        if k=='reference':
            require(configure(e,True)==proof)
        else:
            configure(e)
        engines[k]=e
    data=zip(tasks(base,['direct-external','direct-longer']),json.loads((base/'losses.json').read_text()),
             map(json.loads,(here.parent/'diagnosis/horizon.jsonl').read_text().splitlines()),strict=True)
    for (_,i,_,opening,g),trial,old in data:
        b=chess.Board()
        for token in (opening+' '+g['moves']).split()[:trial['selected']['ply']-1]:
            b.push_uci(token)
        require(i==old['round'] and b.fen()==old['fen']==trial['fen'])
        options=old['options']
        picks={}
        for name in ('direct','activity','forcing'):
            pick=analyze(engines[name],b,trial['budget'])
            m=pick['move']
            if name=='direct':
                require(pick['san']==old['rows'][0]['move'])
            if m not in options:
                options[m]=analyze(engines['reference'],b,200000,b.parse_uci(m))
            pick['forced']=options[m]['score']
            picks[name]=pick
        print(json.dumps(dict(round=i,side=old['side'],fen=b.fen(),budget=trial['budget'],reference=old['reference'],
            moves=picks,options=options),separators=(',',':')),flush=True)
