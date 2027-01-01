"""Retry each of eight selected website-build decisions at equal node budgets."""
from pathlib import Path
from hashlib import sha256
import chess.engine
import chess.pgn
import json
import sys

here=Path(__file__).resolve().parent
hashes=json.loads((here/'builds.json').read_text())
reviews=json.loads((here/'review.json').read_text())
logs=list(map(json.loads,(here/'release-external.jsonl').read_text().splitlines()))[1:-1]

def positions():
    with (here/'release-external.pgn').open() as f:
        for i,row in enumerate(reviews):
            game=chess.pgn.read_game(f)
            g=logs[i//2]['games'][i%2]
            b=game.board()
            for move in game.mainline_moves():
                if b.ply()+1==row['selected']['ply']:
                    break
                b.push(move)
            if b.fen()!=row['fen'] or b.san(move)!=row['selected']['played']:
                raise ValueError('Wrong position')
            yield b,g['search'][b.ply()-16],row

def retry(name,exe):
    if sha256(exe.read_bytes()).hexdigest()!=hashes[name]:
        raise ValueError(name)
    results=[]
    with chess.engine.SimpleEngine.popen_uci(str(exe.resolve()),timeout=180) as cf:
        for b,(n,d),r in positions():
            item=dict(round=r['round'],side=r['side'],played=r['selected']['played'],depth=d,
                      reference=r['free']['san'],searches=[])
            for limit in (n,240000,1200000):
                s=cf.analyse(b,chess.engine.Limit(nodes=limit),game=object())
                item['searches'].append(dict(budget=limit,used=s['nodes'],depth=s['depth'],
                    move=b.san(s['pv'][0]),score=str(s['score'].relative),line=b.variation_san(s['pv'])))
            if name=='release' and item['searches'][0]['move']!=item['played']:
                raise ValueError('Timed move could not be reproduced at recorded node count')
            results.append(item)
    return results

if __name__=='__main__':
    print(json.dumps(retry(sys.argv[1],Path(sys.argv[2])),indent=2))
