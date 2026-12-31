"""Mix fresh queue rows with a trusted, local, White-POV EPD anchor set."""
import argparse
import csv
import json
from pathlib import Path
import random
import chess
import chess.engine
from openings import SF


def key(board):
    # Exactly the features the trainer sees, including color-reversed twins.
    return (board if board.turn else board.mirror()).board_fen()


def read_live(source, limit, after):
    previous = after
    seen = set()
    for fields in csv.reader(source):
        if len(fields) != 5:
            raise ValueError('Invalid queue export')
        seq, fen, gma, reference, result = fields
        seq, gma, reference = int(seq), int(gma), int(reference)
        if seq <= previous:
            raise ValueError('Repeated or out-of-order queue IDs')
        previous = seq
        try:
            board = chess.Board(fen)
        except ValueError:
            continue
        if (not board.is_valid() or board.is_check() or board.is_game_over() or
                any(m.promotion or board.is_capture(m) for m in board.legal_moves) or
                abs(gma-reference) < 120 or max(abs(gma),abs(reference)) > 20000 or
                result not in ('*', '1-0', '0-1', '1/2-1/2') or key(board) in seen):
            continue
        seen.add(key(board))
        yield seq, board, reference, result
        if len(seen) >= limit:
            break


def anchor_sample(stream, blocked, size, rng):
    # Stream the large anchor set and sample without replacement.
    selected = []
    seen = set(blocked)
    for line in stream:
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        fen, score, outcome = [s.strip() for s in line.split('|')]
        board = chess.Board(fen)
        if (not board.is_valid() or abs(int(score)) > 20000 or
                outcome not in ('1-0','0-1','1/2-1/2','*','0','1','0.5')):
            raise ValueError('Unusable anchor row')
        identity = key(board)
        if identity in seen:
            continue
        seen.add(identity)
        if len(selected) < size:
            selected.append(line.strip())
        else:
            i = rng.randrange(len(seen)-len(blocked))
            if i < size:
                selected[i] = line.strip()
    if len(selected) != size:
        raise ValueError('Too few independent anchors for the 30/70 split')
    return selected


def mix(live, anchors, teacher, after=0, limit=30000):
    fresh, seen = [], set()
    rng = random.Random(909)
    for seq, board, _, outcome in read_live(live, limit, after):
        # Client labels are untrusted. Re-score locally before training.
        score = teacher(board)
        if score is None or abs(score) > 20000:
            continue
        fresh.append((seq, f'{board.fen()} | {score} | {outcome}'))
        seen.add(key(board))
    groups = len(fresh)//3
    if not groups:
        raise ValueError('Need at least three new, distinct, quiet positions')
    # Do not consume the remainder when advancing the cursor.
    accepted = fresh[:groups*3]
    rows = anchor_sample(anchors, seen, groups*7, rng) + [line for _,line in accepted]
    rng.shuffle(rows)
    return rows, {'cursor':accepted[-1][0], 'live':groups*3, 'anchor':groups*7}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    parser.add_argument('anchor', type=Path)
    parser.add_argument('cursor', type=int)
    args = parser.parse_args()
    root = args.directory
    with (root/'queue.csv').open() as live, args.anchor.open() as anchors, \
            chess.engine.SimpleEngine.popen_uci(['node', str(SF)], timeout=90) as teacher:
        def score(board):
            return teacher.analyse(board, chess.engine.Limit(depth=15))['score'].white().score()
        rows, meta = mix(live, anchors, score, args.cursor)
    (root/'mixed.epd').write_text('\n'.join(rows)+'\n')
    (root/'mix.json').write_text(json.dumps(meta))
    print(f"Mix: {meta['live']} current, {meta['anchor']} anchor")


if __name__ == '__main__':
    main()
