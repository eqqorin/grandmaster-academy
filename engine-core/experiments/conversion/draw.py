"""Reproduce the actual moves one node budget at a time in the drawn game."""
import json,sys
from pathlib import Path
from contextlib import ExitStack
import chess.engine, chess.pgn
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'initiative'))
from review import analyze,digest
from audit import require

def replay(engines,pair,number,keys):
    game=next(g for g in pair['games'] if g['score']==0.5)
    require(pair['index']==number-1 and game['white']==1)
    board=chess.Board()
    for token in pair['opening'].split():
        board.push_uci(token)
    decisions=[]
    for i,token in enumerate(game['moves'].split()):
        require(not board.is_repetition(3) and not board.is_game_over())
        if not board.turn:
            n,depth=game['search'][i]
            trial,control=[analyze(e,board,n) for e in engines]
            require(trial['move']==token and trial['depth']==depth)
            decisions.append(dict(ply=board.ply()+1,budget=n,**{keys[0]:trial,keys[1]:control}))
        board.push_uci(token)
    require(board.is_repetition(3) and game['termination']=='THREEFOLD_REPETITION')
    return dict(round=number,side='black',fen=board.fen(),plies=board.ply(),
                changed=[d['ply'] for d in decisions if d[keys[0]]['move']!=d[keys[1]]['move']],
                decisions=decisions)

if __name__=='__main__':
    hashes=json.loads((here/'builds.json').read_text())
    require(sys.argv[3:] in ([],['--revised']))
    revised='--revised' in sys.argv
    number=191 if revised else 34
    keys=['revised','release'] if revised else ['release','previous']
    ids=['revised','history'] if revised else ['history','previous']
    with ExitStack() as group:
        engines=[]
        for name,path in zip(ids,map(Path,sys.argv[1:3]),strict=True):
            require(hashes[name]==digest(path))
            engines.append(group.enter_context(chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120)))
        data=here/('revised-external.jsonl' if revised else 'history-external.jsonl')
        header,*pairs,footer=map(json.loads,data.read_text().splitlines())
        require(footer['complete'] and header['engine_sha256'][0]==hashes[ids[0]])
        pair,=[row for row in pairs if row['index']==number-1]
        print(json.dumps(replay(engines,pair,number,keys),indent=2))
