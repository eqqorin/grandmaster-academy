"""Recheck the first serious discrepancies with more nodes per candidate."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys
import chess.engine
from review import HERE, STOCKFISH, analyze, cases, configure, digest

def probe(job):
    b, move = job
    with chess.engine.SimpleEngine.popen_uci(str(sf), timeout=120) as engine:
        configure(engine, True)
        cp, pv = analyze(engine, b, 1_000_000, move)
    return dict(ply=b.ply(), fen=b.fen(), move=b.san(pv[0]), fixed=move is not None,
                cp=cp, line=b.variation_san(pv[:12]))

if __name__ == '__main__':
    sf = Path(sys.argv[1]).resolve()
    if digest(sf) != STOCKFISH:
        raise ValueError('Expected Stockfish 19')
    early = json.loads((HERE / 'diagnosis.json').read_text())['decisions']
    jobs = []
    for i,b,played in cases():
        row = next(r for r in early if r['ply'] == b.ply())
        if row['loss'] < 50 or row['best_cp'] < -250:
            continue
        jobs.extend((b, mv) for mv in [None, played, b.parse_san(row['best'])])
    with ThreadPoolExecutor(3) as pool:
        checks = list(pool.map(probe, jobs))
    print(json.dumps(dict(sha256=STOCKFISH,nodes=1_000_000, checks=checks), indent=2))
