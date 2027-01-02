"""Read only the frozen set of complete Crownforge vs Crownforge PGNs."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import re
import subprocess
import sys

import chess.pgn

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / 'levers'))
from branches_cf import positions, require, digest, load


def fingerprint(s):
    return sha256(s.encode()).hexdigest()


def features(b):
    """Sparse indices in White and Black views. Normalize the king's wing."""
    def view(side):
        us, them = b.king(side), b.king(not side)
        flip = (0 if side else 56) ^ (7 if us & 4 else 0)
        idx = [96 + (us ^ flip), 160 + (them ^ flip)]
        for c, offset in ((side, 0), (not side, 48)):
            mask = b.occupied_co[c] & b.pawns
            idx.extend(sorted(offset + (p ^ flip) - 8 for p in chess.scan_forward(mask)))
        return tuple(idx)
    return view(True), view(False)


def candidates(g, counts):
    hdr = g.headers
    require(not g.errors and hdr['Event'] == 'Crownforge research' and
            all(re.fullmatch(r'gma-engine-v1\.1-smp-tb \([0-9a-f]{12}\)', hdr[c])
                for c in ('White', 'Black')))
    require('FEN' not in hdr and hdr['OpeningPlies'] == '16')
    board = chess.Board()
    pool = []
    for move in g.mainline_moves():
        require(board.is_legal(move))
        noisy = board.is_capture(move) or move.promotion
        board.push(move)
        if board.ply() == 8:
            group = fingerprint(' '.join(board.fen().split()[:4]))
        if board.ply() <= 16 or noisy or board.is_check() or board.pawns.bit_count() < 6:
            continue
        phase = ((board.bishops | board.knights).bit_count() +
                 2 * board.rooks.bit_count() + 4 * board.queens.bit_count())
        if phase >= 6:
            fen = board.fen()
            pool.append((fingerprint(fen), fen, tuple(sorted(features(board)))))
    require(board.result(claim_draw=True) == hdr['Result'] != '*')
    counts['games'] += 1
    split = {0: 'test', 1: 'validation'}.get(int(group, 16) % 10, 'train')
    return tuple(board.move_stack), split, group, sorted(pool)


def inputs():
    path = HERE / 'inputs.json'
    if path.exists():
        return load(path)
    files = {}
    for p in sorted(ROOT.rglob('*.pgn')):
        if HERE in p.parents:
            continue
        data = p.read_text()
        if data.startswith('[Event "Crownforge research"]') and 'Stockfish' not in data:
            files[str(p.relative_to(ROOT))] = digest(p)
    return files


def collect(work, probe):
    files = inputs()
    games, groups = set(), set()
    structures = {tuple(sorted(features(b))) for b, _ in positions()}
    counts, splits = Counter(), Counter()
    rows = []
    for relative, checksum in files.items():
        path = ROOT / relative
        require(digest(path) == checksum)
        with path.open() as f:
            while g := chess.pgn.read_game(f):
                game, split, group, pool = candidates(g, counts)
                if game in games:
                    continue
                games.add(game)
                groups.add(group)
                selected = 0
                for _, fen, key in pool:
                    if key in structures:
                        continue
                    structures.add(key)
                    rows.append([split, group, fen])
                    splits[split] += 1
                    selected += 1
                    if selected == 32:
                        break
    require(counts['games'] == 1904 and len(splits) == 3)
    raw = ''.join(row[2] + '\n' for row in rows)
    scores = subprocess.check_output([str(probe.resolve())], text=True, input=raw)
    with (work / 'positions.jsonl').open('x') as stream:
        for row, line in zip(rows, scores.splitlines(), strict=True):
            static, other = map(int, line.split())
            require(other == 0)
            print(json.dumps(row + [static]), file=stream)
    report = dict(files=len(files), games=counts['games'], unique_games=len(games),
                  groups=len(groups), positions=len(rows), splits=splits,
                  sha256=digest(work / 'positions.jsonl'), probe=digest(probe))
    for name, data in [('inputs', files), ('sampling', report)]:
        with (work / (name + '.json')).open('x') as output:
            print(json.dumps(data, indent=2), file=output)
    print(report)


if __name__ == '__main__':
    collect(*map(Path, sys.argv[1:]))
