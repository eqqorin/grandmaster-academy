"""Find promising moments in verified full-reference games for offline review."""
from argparse import ArgumentParser
from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path

import chess
import chess.engine
import chess.pgn

from defensive_decisions import analyze
from gauntlet import configure, digest


def screen(inp):
    binary, settings, path, record = inp
    games = []
    if digest(path) != record['pgn_sha256']:
        raise ValueError("Unexpected game record")
    with (chess.engine.SimpleEngine.popen_uci(str(binary.resolve()), timeout=90) as ref,
          path.open() as stream):
        if configure(ref, True) != settings:
            raise ValueError("Different reference configuration")
        while game := chess.pgn.read_game(stream):
            b = game.board()
            h = game.headers
            if game.errors or h['OpeningPlies'] != "16" or h['Result'] == "*":
                raise ValueError("Invalid game")
            side = h['White'].startswith("gma-engine-")
            if (record['candidate'][:12] not in h['White' if side else 'Black']
                    or not h['Black' if side else 'White'].startswith(settings['name'])):
                raise ValueError("Different players")
            pool = []
            for i, m in enumerate(game.mainline_moves()):
                # Skip both initial handoffs. Crownforge must already have
                # played one move, and the reference must have replied.
                if i >= 18 and b.turn == side:
                    pos = b.copy(stack=False)
                    score, _ = analyze(ref, pos, 12000)
                    pool.append((score, i, pos, m))
                b.push(m)
            if b.result(claim_draw=True) != h['Result']:
                raise ValueError("False result")
            best = []
            for score, i, pos, move in sorted(pool, key=lambda x: (-x[0], x[1]))[:2]:
                deep, pv = analyze(ref, pos, 240000)
                best.append(dict(ply=i+1, fen=pos.fen(), screen_cp=score, review_cp=deep,
                                 played=pos.san(move), best=pos.san(pv[0]), line=pos.variation_san(pv[:6])))
            games.append(dict(round=h['Round'], color=chess.COLOR_NAMES[side],
                              positions=len(pool), reviews=best))
    if len(games) != 2 * record['pairs']:
        raise ValueError("Wrong game count")
    return dict(source=path.name, pgn_sha256=record['pgn_sha256'], games=games)


def run(teacher, proof, dirs, workers):
    if digest(teacher) != proof['sha256'] or not 1 <= workers <= 8:
        raise ValueError("Wrong teacher or worker count")
    jobs = []
    names = set()
    for record in proof['matches']:
        hits = [p / record['pgn'] for p in dirs if (p / record['pgn']).is_file()]
        if len(hits) != 1 or record['pgn_sha256'] in names:
            raise ValueError("Missing or duplicate match")
        names.add(record['pgn_sha256'])
        jobs.append((teacher, proof['reference'], hits[0], record))
    if not jobs:
        raise ValueError("No verified matches")
    with ProcessPoolExecutor(max_workers=workers) as pool:
        data = list(pool.map(screen, jobs))
    return dict(teacher=proof['sha256'], reference=proof['reference'], screen_nodes=12000, review_nodes=240000,
                positions=sum(g['positions'] for study in data for g in study['games']), matches=data)


if __name__ == '__main__':
    p = ArgumentParser(description=__doc__)
    p.add_argument('--teacher', type=Path, required=True)
    p.add_argument('--verified', type=Path, required=True)
    p.add_argument('--workers', type=int, default=3)
    p.add_argument('archives', type=Path, nargs='+')
    a = p.parse_args()
    print(json.dumps(run(a.teacher, json.loads(a.verified.read_text()), a.archives, a.workers), indent=2))
