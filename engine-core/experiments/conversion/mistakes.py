"""Compare the five persistent mistakes under the original game histories."""
from pathlib import Path
from contextlib import ExitStack
import sys,json
import chess.pgn, chess.engine
here=Path(__file__).resolve().parent
prior=here.parent/'twopawns'
sys.path.insert(0,str(here.parent/'initiative'))
from audit import require
from review import analyze, digest, configure

def compare(sf,trial):
    cases=json.loads((prior/'children.json').read_text())
    out=[]
    with (prior/'pawns-external.pgn').open() as src:
        games=[chess.pgn.read_game(src) for _ in range(16)]
    for row in cases:
        game=next(g for g in games if g.headers['Round']==str(row['round']) and
                  g.headers[row['side'].title()].startswith('gma-engine-'))
        b=game.board()
        for move in game.mainline_moves():
            if b.fen()==row['fen']:
                break
            b.push(move)
        played,alternative=[b.parse_uci(m['move']) for m in row['forced']]
        require(move==played and b.fen()==row['fen'] and not game.errors)
        reference={r['san']:r for r in row['forced']}
        tests=[]
        for prior_test in row['tests']:
            n=prior_test['nodes']
            choice=analyze(trial,b,n)
            if choice['san'] not in reference:
                reference[choice['san']]=analyze(sf,b,2000000,b.parse_uci(choice['move']))
            replies=[]
            for m in [played,alternative]:
                b.push(m)
                replies.append(analyze(trial,b,n))
                b.pop()
            tests.append(dict(budget=n, original=b.san(played), alternative=b.san(alternative),
                choice=choice,delta=reference[choice['san']]['score']-reference[b.san(played)]['score'],
                before=prior_test['estimated_gain'],after=replies[0]['score']-replies[1]['score'],replies=replies))
        out.append(dict(round=row['round'],side=row['side'],fen=b.fen(),tests=tests,reference=reference))
    return out

if __name__=='__main__':
    hashes=json.loads((here/'builds.json').read_text())
    with ExitStack() as group:
        require(sys.argv[3:] in ([],['--revised']))
        paths=list(map(Path,sys.argv[1:3]))
        require(list(map(digest,paths))==[hashes['reference'],hashes['revised' if '--revised' in sys.argv else 'pressure']])
        sf,trial=[group.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120)) for p in paths]
        require(configure(sf,True)==json.loads((prior/'verified.json').read_text())['reference'])
        print(json.dumps(compare(sf,trial),indent=2))
