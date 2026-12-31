"""Check every zero-work move with a fresh full-history search, without changing any game."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys
import chess.engine
import chess.pgn
from focus import HERE, configure, digest, search


def analyze(directory, ref, source=HERE, tag="scout-external"):
    meta = json.loads((source/'matches.json').read_text())[tag]
    pgn = source/(tag+'.pgn')
    paths = [directory/'trial-uci',ref]
    if list(map(digest,paths))!=meta['hashes'] or digest(pgn)!=meta['pgn_sha256']:
        raise ValueError('Changed match')
    zeros = {(rec['round'],rec['ply']):rec for rec in meta['candidate_depth_zero']}
    checks = []
    with ExitStack() as stack,pgn.open() as f:
        player,judge = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=90))
                        for p in paths]
        configure(player)
        if configure(judge,True)!=meta['reference']:
            raise ValueError('Reference settings')
        while game:=chess.pgn.read_game(f):
            b = game.board()
            for i,m in enumerate(game.mainline_moves(),1):
                k = (int(game.headers['Round']),i)
                side = 'White' if b.turn else 'Black'
                if k in zeros and meta['hashes'][0][:12] in game.headers[side]:
                    evt = zeros.pop(k)
                    played = b.san(m)
                    reference = search(judge,b,1200000)
                    answers = [search(player,b,n) for n in [12000,150000,800000]]
                    options = dict.fromkeys([played,reference['choice'],*[a['choice'] for a in answers]])
                    forced = {name:search(judge,b,1200000,name) for name in options}
                    checks.append(dict(event=evt,fen=b.fen(),played=played,legal=b.legal_moves.count(),
                                       reference=reference,trial=answers,forced=forced))
                b.push(m)
    if zeros:
        raise ValueError('Missing flagged move')
    return dict(source=digest(pgn),engines=meta['hashes'],checks=checks)


if __name__=='__main__':
    args = sys.argv[1:]
    opts = {}
    if args and args[0] == '--repetitions':
        opts = dict(source=HERE.parent/'repetitions', tag='visit-external')
        args = args[1:]
    if len(args) != 2:
        raise SystemExit('Expected [--repetitions] DIRECTORY REFERENCE')
    print(json.dumps(analyze(*map(Path,args), **opts),indent=2))
