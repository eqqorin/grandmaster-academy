"""Repeat every changed defensive decision at 16 times the Crownforge budget."""
from contextlib import ExitStack
from pathlib import Path
import json
import sys

import chess.engine
import chess.pgn

from diagnostic import ROOT, configure, digest, search


def deepen(trial, combined, judge):
    path = ROOT/'second/flags.json'
    data = json.loads(path.read_text())
    builds = [trial,combined,judge]
    archive = ROOT/'second/return-external.pgn'
    if list(map(digest,builds)) != data['hashes'] or digest(archive) != data['pgn']:
        raise ValueError('Source changed')
    different = {r['fen']:r for r in data['cases'] if r['lines'][0]['choice']!=r['lines'][1]['choice']}
    cases = []
    with ExitStack() as stack:
        players = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                   for p in builds]
        for p in players[:2]:
            configure(p)
        if configure(players[2],True)!=json.loads((ROOT/'verified.json').read_text())['reference']:
            raise ValueError('Unexpected reference')
        with archive.open() as stream:
            while g:=chess.pgn.read_game(stream):
                if g.errors:
                    raise ValueError('Corrupt game')
                b=g.board()
                for ply,m in enumerate(g.mainline_moves(),1):
                    row = different.get(b.fen())
                    if row and ply==row['ply'] and g.headers['Round']==row['round']:
                        if b.san(m)!=row['played']:
                            raise ValueError('Corrupt move')
                        different.pop(b.fen())
                        pair=[search(p,b,1920000) for p in players[:2]]
                        options = dict.fromkeys([*row['forced'],*[r['choice'] for r in pair]])
                        forced={c:search(players[2],b,2000000,c) for c in options}
                        cases.append(dict(round=row['round'],ply=ply,fen=b.fen(),lines=pair,forced=forced))
                        print(row['round'],ply,[v['choice'] for v in pair],
                              {c:r['score'] for c,r in forced.items()},file=sys.stderr,flush=True)
                    b.push(m)
    if different or len(cases)!=3:
        raise ValueError('Missing comparison')
    return dict(input=digest(path),builds=data['hashes'],cases=cases)


if __name__=='__main__':
    print(json.dumps(deepen(*map(Path,sys.argv[1:])),indent=2))
