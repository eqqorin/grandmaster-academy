"""Find high-impact choices in the previous 16 games with full history."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'continuation'))
from diagnostic import configure, digest, search


def review(directory, reference):
    old = HERE.parent/'races'
    meta = json.loads((old/'matches.json').read_text())['race-external']
    path = old/'race-external.pgn'
    hashes = [directory/'clean-uci',directory/'trial-uci',reference]
    builds = [digest(p) for p in hashes]
    if digest(path)!=meta['pgn_sha256'] or builds[-1] not in (HERE/'PLAN.md').read_text():
        raise ValueError('Unexpected inputs')
    games = []
    with ExitStack() as stack, path.open() as src:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                   for p in hashes]
        for p in engines[:2]:
            configure(p)
        ref = engines[2]
        if configure(ref,True)!=meta['reference']:
            raise ValueError('Unexpected settings')
        while game:=chess.pgn.read_game(src):
            white = game.headers['White'].startswith('gma-engine-')
            if game.errors or not game.end().board().is_checkmate():
                raise ValueError('Damaged game')
            board = game.board()
            rows, actions = [], list(game.mainline_moves())
            for i,move in enumerate(actions):
                if i>=16 and board.turn==white:
                    start = search(ref,board,12000)
                    after = board.copy()
                    after.push(move)
                    reply = search(ref,after,12000)
                    rows.append([i+1,board.san(move),start['choice'],start['score'],-reply['score'],
                                 len(board.piece_map())])
                board.push(move)
            # Select one position per game, without looking at either test engine.
            choices = [r for r in rows if r[1]!=r[2] and abs(r[3])<=100 and r[5]>=12]
            if not choices:
                raise ValueError('No near-equal test decision')
            chosen = max(choices,key=lambda r:r[3]-r[4])
            b = game.board()
            for move in actions[:chosen[0]-1]:
                b.push(move)
            pair = [search(p,b,150000) for p in engines[:2]]
            best = search(ref,b,800000)
            moves = dict.fromkeys([chosen[1],chosen[2],best['choice'],*[x['choice'] for x in pair]])
            scores = {m:search(ref,b,800000,m) for m in moves}
            games.append(dict(round=game.headers['Round'],side='w' if white else 'b',screen=rows,
                              selected=chosen,fen=b.fen(),answers=pair,best=best,forced=scores))
            print(len(games),chosen,pair[0]['choice'],pair[1]['choice'],{m:x['score'] for m,x in scores.items()},
                  file=sys.stderr,flush=True)
    if len(games)!=16 or sum(len(g['screen']) for g in games)!=meta['turns'][0]:
        raise ValueError('Dropped decisions')
    return dict(engines=builds,pgn=digest(path),games=games)


if __name__=='__main__':
    print(json.dumps(review(*map(Path,sys.argv[1:])),indent=2))
