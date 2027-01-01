"""Retry the previous release's selected opening errors with complete histories."""
import sys,json
from pathlib import Path
import chess.engine,chess.pgn
from contextlib import ExitStack
here=Path(__file__).resolve().parent
previous=here.parent/'evasions'
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze,configure,digest

def examine(tag,name,engine,sf):
    with (previous/(tag+'.pgn')).open() as stream:
        for record in json.loads((previous/(name+'.json')).read_text()):
            g=chess.pgn.read_game(stream)
            b=g.board()
            for move in g.mainline_moves():
                if b.ply()+1==record['selected']['ply']:break
                b.push(move)
            if b.fen()!=record['fen'] or g.errors or b.san(move)!=record['selected']['played']:
                raise ValueError('Wrong history')
            n=record.get('budget',record.get('nodes'))
            r=analyze(engine,b,n)
            scores=record['forced'].copy()
            if r['san'] not in scores:
                scores[r['san']]=analyze(sf,b,600000 if tag!='start' else 1000000,b.parse_uci(r['move']))
            yield dict(round=record.get('round','start'),side=record['side'],fen=b.fen(),budget=n,
                       played=b.san(move),trial=r['san'],cp=scores[b.san(move)]['score'],
                       trial_cp=scores[r['san']]['score'],line=r['line'])

trial,teacher=map(Path,sys.argv[1:])
if digest(teacher)!=json.loads((previous/'verified.json').read_text())['sha256']:raise ValueError('Reference mismatch')
with chess.engine.SimpleEngine.popen_uci(str(trial.resolve()),timeout=120) as engine, chess.engine.SimpleEngine.popen_uci(str(teacher.resolve()),timeout=120) as sf:
    if configure(sf,True)!=json.loads((previous/'verified.json').read_text())['reference']:raise ValueError('Settings')
    results=list(examine('evasions-external','diagnosis',engine,sf))+list(examine('start','openings',engine,sf))
    if len(results)!=18:raise ValueError('Number of games')
    print(json.dumps(results,indent=2))
