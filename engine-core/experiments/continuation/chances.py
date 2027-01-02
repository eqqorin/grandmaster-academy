"""Review the draw and highest screened position in the match with a separate native build."""
from pathlib import Path
import json
import sys

import chess.engine
import chess.pgn

from diagnostic import ROOT, EARLIER, configure, digest, search
from opportunities import screen


def analyze(binary):
    previous = json.loads((EARLIER / 'verified.json').read_text())
    proof = json.loads((ROOT / 'verified.json').read_text())
    entry, = proof['matches']
    pgn = ROOT / entry['pgn']
    if (digest(binary) != previous['sha256'] or proof['reference'] != previous['reference']
            or proof['sha256'] == previous['sha256'] or digest(pgn) != entry['pgn_sha256']):
        raise ValueError('Unexpected build or archive')
    data = screen((binary, proof['reference'], pgn, entry))
    count = sum(g['positions'] for g in data['games'])
    print(count, 'positions', file=sys.stderr, flush=True)
    peak = max((dict(r, color=g['color'], round=g['round']) for g in data['games']
                for r in g['reviews']), key=lambda row:row['review_cp'])
    print(peak, file=sys.stderr, flush=True)
    with pgn.open() as src:
        games = []
        while game := chess.pgn.read_game(src):
            games.append(game)
    draw, = [g for g in games if g.headers['Result'] == '1/2-1/2']
    if draw.headers['Termination'] != 'threefold repetition' or not draw.headers['White'].startswith('gma-engine-'):
        raise ValueError('Unexpected result')
    matches = [g for g in games if g.headers['Round'] == peak['round']
               and g.headers[peak['color'].title()].startswith('gma-engine-')]
    top, = matches
    with chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=90) as ref:
        if configure(ref, True) != proof['reference']:
            raise ValueError('Inconsistent settings')
        b = top.board()
        for m in list(top.mainline_moves())[:peak['ply']-1]:
            b.push(m)
        if b.fen() != peak['fen']:
            raise ValueError('Different position')
        best = search(ref,b,2000000)
        choices = dict.fromkeys([peak['played'],peak['best'],best['choice']])
        forced = {m:search(ref,b,2000000,m) for m in choices}
        print(best, forced, file=sys.stderr, flush=True)
        b = draw.board()
        history = {}
        estimates = []
        for ply, move in enumerate(draw.mainline_moves(),1):
            if b.is_repetition(3) or b.is_fifty_moves() or b.is_game_over():
                raise ValueError('Play after termination')
            if ply>16:
                ev = search(ref,b,120000)
                estimates.append(dict(ply=ply,played=b.san(move),white_cp=ev['score'] if b.turn else -ev['score'],
                                      analysis=ev))
            b.push(move)
            history.setdefault(b.fen().rsplit(' ',2)[0],[]).append(ply)
        seen = history[b.fen().rsplit(' ',2)[0]]
        if len(seen)!=3 or not b.is_repetition(3):
            raise ValueError('Missing repetitions')
        standouts = []
        for row in (min(estimates,key=lambda x:x['white_cp']),max(estimates,key=lambda x:x['white_cp'])):
            pos = draw.board()
            for m in list(draw.mainline_moves())[:row['ply']-1]:
                pos.push(m)
            review = search(ref,pos,2000000)
            standouts.append(dict(ply=row['ply'],fen=pos.fen(),white_cp=review['score'] if pos.turn else -review['score'],
                                  best=review,played=search(ref,pos,2000000,row['played'])))
    return dict(postgame_teacher=digest(binary),match_opponent=proof['sha256'],settings=proof['reference'],
                screen_nodes=12000,review_nodes=240000,positions=count,screen=data,
                highest=dict(entry=peak,best=best,forced=forced),draw=dict(round=draw.headers['Round'],
                final=b.fen(),occurrences=seen,standouts=standouts,positions=estimates))


if __name__ == '__main__':
    print(json.dumps(analyze(Path(sys.argv[1])),indent=2))
