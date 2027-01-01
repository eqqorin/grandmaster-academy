"""Provide legal mating trees where the installed table files stop at KQvK."""
import json,sys
from pathlib import Path
import chess,chess.engine
from start import configure,require,here,digest
from trace import ids,proof,tasks


def positions():
    rows=[r for group in json.loads((here/'endings.json').read_text()).values() for r in group if r['wdl'] is None]
    for r in rows:
        tag=r['tag']
        source=here.parent/'exchanges' if tag.startswith('direct') else here
        for name,index,ms,opening,g in tasks(source,[tag]):
            if index!=r['round'] or (g['white']==0)!=(r['ply']%2==1):
                continue
            b=chess.Board()
            for m in (opening+' '+g['moves']).split()[:r['ply']-1]:
                b.push_uci(m)
            require(b.fen()==r['fen'])
            yield b
            break
        else:
            raise ValueError('Missing game')


def prove(b,defender,engine,moves):
    if b.is_checkmate():
        require(b.turn==defender)
        return 0
    require(not b.is_game_over() and not b.is_repetition(3) and not b.is_fifty_moves())
    require(len(b.move_stack)<start+20)
    options=list(b.legal_moves)
    if b.turn!=defender:
        key=b.board_fen()+(' w' if b.turn else ' b')
        if key not in moves and engine:
            result=engine.analyse(b,chess.engine.Limit(nodes=15000),game=object())
            moves[key]=result['pv'][0].uci()
        selected=b.parse_uci(moves[key])
        require(selected in options)
        options=[selected]
    lengths=[]
    for m in options:
        b.push(m)
        lengths.append(1+prove(b,defender,engine,moves))
        b.pop()
    return max(lengths)

if __name__=='__main__':
    engine=None
    if len(sys.argv)>1:
        path=Path(sys.argv[1])
        require(digest(path)==ids['reference'])
        engine=chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=120)
        require(configure(engine,True)==proof)
        moves={}
    else:
        moves=json.loads((here/'mates.json').read_text())['moves']
    try:
        trees=[]
        for b in positions():
            start=b.ply()
            length=prove(b,b.turn,engine,moves)
            trees.append(dict(fen=b.fen(),max_plies=length))
            print(len(trees),length,len(moves),file=sys.stderr,flush=True)
        print(json.dumps(dict(trees=trees,moves=moves),indent=2))
    finally:
        if engine:engine.quit()
