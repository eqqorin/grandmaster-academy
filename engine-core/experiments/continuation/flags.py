"""Recheck every early defensive flag on the second host with full game history."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys

import chess.engine
import chess.pgn
from diagnostic import ROOT, configure, digest, search


def review(data, reference, trial, combined):
    gamefile=data/'return-external.pgn'
    issues=json.loads((data/'slips.json').read_text())
    expected=json.loads((ROOT/'recheck.json').read_text())['engines'][1]
    if (issues['games']!=32 or digest(reference)!=issues['sha256'] or digest(trial)!=expected
            or issues['sources']!={gamefile.name:digest(gamefile)} or digest(combined)==expected):
        raise ValueError('Wrong inputs')
    selected={r['fen']:r for r in issues['decisions']}
    results=[]
    with ExitStack() as stack:
        players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                 for p in (trial,combined,reference)]
        for p in players[:2]:
            configure(p)
        if configure(players[2],True)!=issues['reference']:
            raise ValueError('Wrong reviewer')
        with gamefile.open() as src:
            while game:=chess.pgn.read_game(src):
                if game.errors:
                    raise ValueError('Invalid game')
                b=game.board()
                for ply,m in enumerate(game.mainline_moves(),1):
                    row=selected.get(b.fen())
                    if row and row['ply']==ply and row['round']==game.headers['Round']:
                        side='White' if b.turn else 'Black'
                        if row['move']!=b.san(m) or expected[:12] not in game.headers[side]:
                            raise ValueError('Mismatched game or move')
                        selected.pop(b.fen())
                        lines=[search(p,b,120000) for p in players[:2]]
                        choices=dict.fromkeys([row['move'],row['suggestion'],*[r['choice'] for r in lines]])
                        forced={m:search(players[2],b,440000,m) for m in choices}
                        change=forced[lines[1]['choice']]['score']-forced[lines[0]['choice']]['score']
                        diff=forced[row['suggestion']]['score']-forced[row['move']]['score']
                        results.append(dict(round=row['round'],ply=ply,fen=b.fen(),played=row['move'],
                                            suggested=row['suggestion'],lines=lines,forced=forced,
                                            suggestion_delta=diff,combined_delta=change))
                        print(row['round'],ply,diff,change,file=sys.stderr,flush=True)
                    b.push(m)
    if selected or len(issues['decisions'])!=len(results):
        raise ValueError('Unmatched cases')
    return dict(pgn=digest(gamefile),screen=digest(data/'slips.json'),
                hashes=list(map(digest,(trial,combined,reference))),cases=results)


if __name__=='__main__':
    print(json.dumps(review(*map(Path,sys.argv[1:])),indent=2))
