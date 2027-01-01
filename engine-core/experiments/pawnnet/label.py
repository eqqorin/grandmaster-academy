"""Deterministic offline label shards. Resume only a complete line prefix."""
import json
from pathlib import Path
import sys
import chess.engine
from corpus import digest, load, require, ROOT
from branches_cf import configure

SHARDS = 5
NODES = 1200


def label(work, ref, index):
    expected = load(ROOT / 'levers/storm/verified.json')
    require(digest(ref) == expected['sha256'] and 0 <= index < SHARDS)
    data = work / 'positions.jsonl'
    meta = load(work / 'sampling.json')
    require(meta['sha256'] == digest(data))
    rows = data.read_text().splitlines()
    path = work / f'part-{index}.jsonl'
    used = 0
    if path.exists():
        for line in path.read_text().splitlines():
            i, key, *_ = json.loads(line)
            require(i == used * SHARDS + index and key == meta['sha256'])
            used += 1
    with chess.engine.SimpleEngine.popen_uci(str(ref.resolve())) as sf, path.open('a') as out:
        require(configure(sf, True) == expected['reference'])
        sf.configure({'Hash': 1})
        for i in range(used * SHARDS + index, len(rows), SHARDS):
            _, _, fen, _ = json.loads(rows[i])
            b = chess.Board(fen)
            r = sf.analyse(b, chess.engine.Limit(nodes=NODES), game=object())
            score = r['score'].pov(b.turn).score()
            require(r['pv'] and b.is_legal(r['pv'][0]))
            if r['nodes'] < NODES:
                # Maximum depth can be reached early on forced mates.
                require(score is None and r['nodes'] > 0)
                proof = b.copy()
                for move in r['pv']:
                    require(proof.is_legal(move))
                    proof.push(move)
                require(proof.is_checkmate())
            record = [i, meta['sha256'], score, r['pv'][0].uci(), r['nodes']]
            print(json.dumps(record), file=out, flush=True)
            if index == 0 and i % 5000 == 0:
                print(i, '/', len(rows), flush=True)
    print('Finished shard', index)


if __name__ == '__main__':
    label(Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3]))
