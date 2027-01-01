"""Check the original label archive and independently replay each quiescence line."""
from collections import Counter, defaultdict
from pathlib import Path
import subprocess
import json
import sys
import chess.pgn

HERE = Path(__file__).resolve().parent
Q = HERE.parent / 'quietpairs'
BOOK = HERE.parent / 'rookrace/development.pgn'
sys.path.insert(0, str(Q))
from examples import digest, load, require, group, key
from teacher import read


def save(path, data):
    text = json.dumps(data, indent=2, sort_keys=True) + '\n'
    if path.exists():
        require(path.read_text() == text)
    else:
        with path.open('x') as stream:
            stream.write(text)


def reserved():
    groups, positions = set(), set()
    with BOOK.open() as f:
        for offset in range(152):
            game = chess.pgn.read_game(f)
            require(game and not game.errors)
            if offset < 120:
                continue
            b = game.board()
            for ply, m in enumerate(game.mainline_moves(), 1):
                b.push(m)
                if ply == 8:
                    groups.add(group(b))
            require(b.ply() == 16)
            positions.add(key(b))
    return groups, positions


def trace(program, fens, out):
    with out.open('x') as stream:
        subprocess.run([program, 'trace'], input=''.join(f + '\n' for f in fens),
                       text=True, stdout=stream, check=True)
    rows = out.read_text().splitlines()
    require(len(rows) == len(fens))
    return rows


def verify(fen, raw):
    fields = raw.split('\t')
    if fields[0] == 'limit':
        require(fields[1] == '100000')
        return None, 'limit'
    score, nodes, pv, end, features = fields
    b = chess.Board(fen)
    require(b.is_valid())
    repeated = False
    for token in pv.split():
        b.push_uci(token)
        repeated |= b.is_repetition(2)
    require(b.is_valid() and chess.Board(end).fen() == b.fen())
    x = list(map(int, features.split()))
    orient = (-1) ** len(pv.split())
    require(len(x) == 33 and 0 <= x[2] <= 24 and 0 < int(nodes) <= 100000)
    item = [int(score), orient, pv, b.fen(), *x]
    if repeated or b.is_check() or b.is_game_over():
        return item, 'terminal_or_repeat'
    if orient * x[0] != int(score):
        return item, 'score_mismatch'
    return item, None


def make(work, old):
    ids = load(Q/'labels.json')['scores']
    require(len(ids) == 6)
    for i, label in enumerate(ids):
        require(digest(old/f'scores-{i}.jsonl') == label)
    reserved_groups, reserved_keys = reserved()
    data, fens = [], []
    for i, row, boards, scores, reasons in read(old):
        pair = [b.fen() for b in boards]
        require(len(pair) == 2 and i == len(data))
        data.append((row, pair, scores, reasons))
        fens.extend(pair)
    require(len(fens) == 55060)
    print('Validated original labels and children', len(fens), flush=True)
    raw = trace(work/'parent-probe', fens, work/'baseline.tsv')
    seen, samples = defaultdict(set), []
    for i, (row, pair, scores, reasons) in enumerate(data):
        role, opening, root = row[:3]
        keys = [key(chess.Board(f)) for f in [root, *pair]]
        items = []
        reason = 'teacher' if 'outside' in reasons else None
        for j, f in enumerate(pair):
            item, reject = verify(f, raw[2*i+j])
            if item is not None:
                keys.append(key(chess.Board(item[3])))
            items.append(item)
            reason = reason or reject
        for k in keys:
            seen[k].add(role)
        samples.append((keys, reason, items))
    skips, roles, groups, ends = Counter(), Counter(), {}, set()
    moving = 0
    collisions = sum(len(s) > 1 for s in seen.values())
    overlap = 0
    path = work / 'retained.jsonl'
    with path.open('x') as stream:
        for i, (keys, reason, items) in enumerate(samples):
            row, pair, scores, reasons = data[i]
            role, opening = row[:2]
            if opening in reserved_groups or reserved_keys.intersection(keys):
                reason = 'reserved'
                overlap += 1
            elif any(len(seen[k]) > 1 for k in keys):
                reason = 'cross_split'
            if reason:
                skips[reason] += 1
                continue
            require(groups.setdefault(opening, role) == role)
            roles[role] += 1
            ends.update(keys[-2:])
            moving += sum(bool(item[2]) for item in items)
            y = [v - 15 for v, _, _ in scores]
            print(json.dumps([i, role, opening, pair, y, items]), file=stream)
    n = sum(roles.values())
    require(n + sum(skips.values()) == len(data))
    meta = dict(book=digest(BOOK), plan=digest(HERE/'PLAN.md'), labels=digest(Q/'labels.json'),
                original=len(data), traced=len(raw), nodes=sum(int(r.split('\t')[1]) for r in raw),
                endpoints_with_moves=moving, distinct_canonical_endpoints=len(ends),
                repeated_endpoints=2*n-len(ends), split_collisions=collisions,
                reserved_intersections=overlap, groups=Counter(groups.values()), pairs=n,
                by_split=roles, excluded=skips, retained=digest(path), baseline=digest(work/'baseline.tsv'),
                new_puzzles=0)
    print(meta)
    save(HERE/'sample.json', meta)


if __name__ == '__main__':
    make(*map(Path, sys.argv[1:]))
