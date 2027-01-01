"""Look for a better alternative to the perpetual check and earlier missed wins."""
from pathlib import Path
import json, sys
import chess.pgn, chess.engine
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'initiative'))
from audit import require
from review import analyze, configure, digest


def scan(sf,game,revised):
    board=game.board()
    rows=[]
    positions=[]
    for move in game.mainline_moves():
        if board.ply()>=16 and not board.turn:
            best=analyze(sf,board,150000)
            played=best if best['move']==move.uci() else analyze(sf,board,150000,move)
            rows.append(dict(ply=board.ply()+1,choice=best,played=played,gain=best['score']-played['score']))
            positions.append((board.copy(),move))
        board.push(move)
    require(len(rows)==(102 if revised else 19) and board.is_repetition(3))
    # Recheck the best estimated position, largest apparent missed gain,
    # and selected queen checks or transitions to simpler endings.
    moments=[60,118,144] if revised else [42,44,54]
    selected={max(range(len(rows)),key=lambda i:rows[i]['choice']['score']),
              max(range(len(rows)),key=lambda i:rows[i]['gain'])}
    selected.update(i for i,row in enumerate(rows) if row['ply'] in moments)
    for i in sorted(selected):
        b,m=positions[i]
        data=sf.analyse(b,chess.engine.Limit(nodes=2000000),game=object(),multipv=3)
        alternatives={m,b.parse_uci(rows[i]['choice']['move'])}
        alternatives.update(entry['pv'][0] for entry in data)
        rows[i]['deeper']=[analyze(sf,b,800000,mv) for mv in sorted(alternatives,key=lambda x:x.uci())]
    return rows


if __name__=='__main__':
    require(sys.argv[2:] in ([],['--revised']))
    revised='--revised' in sys.argv
    path=here/('revised-external.pgn' if revised else 'history-external.pgn')
    number='191' if revised else '34'
    ref=Path(sys.argv[1]).resolve()
    require(digest(ref)==json.loads((here/'builds.json').read_text())['reference'])
    with chess.engine.SimpleEngine.popen_uci(str(ref),timeout=150) as sf,path.open() as f:
        require(configure(sf,True)==json.loads((here.parent/'twopawns/verified.json').read_text())['reference'])
        games=[chess.pgn.read_game(f) for _ in range(8 if revised else 16)]
        selected=[g for g in games if g.headers['Round']==number and g.headers['Black'].startswith('gma-engine-')]
        require(len(selected)==1 and selected[0].headers['Result']=='1/2-1/2' and not selected[0].errors)
        print(json.dumps(scan(sf,selected[0],revised),indent=2))
