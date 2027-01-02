"""Retest each White decision in the draw with its logged search budget and game history."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import chess.engine
import chess.pgn

from diagnostic import ROOT, configure, digest, search


def review(default, trial, reference):
    match = json.loads((ROOT/'matches.json').read_text())['context-external']
    archive = ROOT/'context-external.pgn'
    raw = ROOT/'context-external.jsonl'
    check = json.loads((ROOT/'chances.json').read_text())
    if digest(archive)!=match['pgn_sha256'] or digest(raw)!=match['log_sha256']:
        raise ValueError('Archive changed')
    if ([digest(default),digest(trial)] != json.loads((ROOT/'recheck.json').read_text())['engines']
            or digest(reference)!=check['postgame_teacher']):
        raise ValueError('Different builds')
    pairs = [json.loads(s) for s in raw.read_text().splitlines()][1:-1]
    pair, = [pair for pair in pairs if pair['index']+1==int(check['draw']['round'])]
    record, = [g for g in pair['games'] if g['score']==0.5 and g['white']==0]
    with archive.open() as f:
        while game:=chess.pgn.read_game(f):
            if game.headers['Round']==check['draw']['round'] and game.headers['Result']=='1/2-1/2':
                break
        if not game or game.errors or game.end().board().fen()!=check['draw']['final']:
            raise ValueError('Unexpected PGN')
    actions=list(game.mainline_moves())
    if ' '.join(m.uci() for m in actions)!=pair['opening']+' '+record['moves']:
        raise ValueError('Different moves')
    token=object()
    decisions=[]
    with ExitStack() as stack:
        players=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                 for p in (default,trial,reference)]
        for p in players[:2]:
            configure(p)
        judge=players[2]
        if configure(judge, True)!=match['reference']:
            raise ValueError('Unexpected settings')
        b=game.board()
        for i,m in enumerate(actions):
            if i>=16 and b.turn==chess.WHITE:
                n,d=record['search'][i-16]
                moves=[]
                for p in players[:2]:
                    result=p.analyse(b,chess.engine.Limit(nodes=n),game=token)
                    if not 0<result['nodes']<=n:
                        raise ValueError('Invalid search budget')
                    moves.append(dict(choice=b.san(result['pv'][0]),depth=result['depth'],used=result['nodes'],
                                      cp=result['score'].relative.score(mate_score=5000)))
                choices=list(dict.fromkeys([b.san(m),*[r['choice'] for r in moves]]))
                forced={c:search(judge,b,440000,c) for c in choices} if len(choices)>1 else {}
                decisions.append(dict(ply=i+1,played=b.san(m),nodes=n,depth=d,fen=b.fen(),moves=moves,forced=forced))
                if len(decisions)%10==0:
                    print(len(decisions),file=sys.stderr,flush=True)
            b.push(m)
        checks=[]
        flagged=[r for r in decisions if r['forced'] and r['moves'][0]['choice']!=r['played']]
        def diff(r):
            return r['forced'][r['played']]['score']-r['forced'][r['moves'][0]['choice']]['score']
        for row in [min(flagged,key=diff),max(flagged,key=diff)]:
            b=game.board()
            for m in actions[:row['ply']-1]:
                b.push(m)
            forced={c:search(judge,b,2000000,c) for c in row['forced']}
            checks.append(dict(ply=row['ply'],forced=forced))
    if len(decisions)!=65:
        raise ValueError('Missing turns')
    matches=[sum(r['played']==r['moves'][i]['choice'] for r in decisions) for i in range(2)]
    return dict(pgn=digest(archive),log=digest(raw),builds=list(map(digest,(default,trial,reference))),
                agreement=matches,checks=checks,turns=decisions)


if __name__=='__main__':
    print(json.dumps(review(*map(Path,sys.argv[1:])),indent=2))
