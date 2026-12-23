"""Independent release gate for the published CC0 puzzle data.
This tests stored legal solutions and mate tags, not uniqueness of optimal
engine decisions for non-mate puzzles or a player's difficulty calibration.
Run: python -m pip install chess==1.11.2; python tests/puzzles147.py
"""
import hashlib
import json
import re
from pathlib import Path
import chess

ROOT = Path(__file__).resolve().parents[1]
PACKS = ROOT / "assets" / "packs97"
index = json.loads((PACKS / "index.json").read_bytes())
core = json.loads((ROOT / "assets" / "problems.json").read_bytes())
ids = set()
positions = {}
allowed_aliases = {frozenset(("05EX9", "01Me6"))}
moves_checked = 0
mate_positions = 0

def validate(row, expanded=False):
    global moves_checked, mate_positions
    assert isinstance(row, list) and len(row) == 5, row
    pid, fen, moves, rating, theme = row
    assert re.fullmatch(r"[a-zA-Z0-9]{5}", pid) and pid not in ids, pid
    ids.add(pid)
    assert isinstance(rating, int) and 1 <= rating <= 4000, pid
    assert isinstance(theme, str) and re.fullmatch(r"[a-z][a-zA-Z0-9]{0,24}", theme), pid
    assert isinstance(moves, list) and 1 <= len(moves) <= 31 and len(moves) % 2, pid
    board = chess.Board(fen)
    assert board.is_valid(), (pid, fen, board.status())
    position = " ".join(fen.split()[:4])
    if position in positions:
        assert not expanded and frozenset((pid, positions[position])) in allowed_aliases, (pid, positions[position])
    else:
        positions[position] = pid
    for uci in moves:
        assert isinstance(uci, str) and re.fullmatch(r"[a-h][1-8][a-h][1-8][qrbn]?", uci), (pid, uci)
        move = chess.Move.from_uci(uci)
        assert not board.is_game_over(claim_draw=False), (pid, "line continues after a terminal position")
        assert board.is_legal(move), (pid, board.fen(), uci)
        board.push(move)
        moves_checked += 1
    if theme.startswith("mateIn"):
        assert len(moves) == 2*int(theme[-1])-1 and board.is_checkmate(), (pid, theme, moves)
        mate_positions += 1

for row in core:
    validate(row)
assert len(positions) == 1394
assert len(index["sets"]) == 104
total = 0
for pack in index["sets"]:
    name = pack["name"]
    assert re.fullmatch(r"p\d{3}-[a-f0-9]{12}", name)
    raw = (PACKS / (name + ".json")).read_bytes()
    assert hashlib.sha256(raw).hexdigest()[:12] == name[-12:], name
    rows = json.loads(raw)
    assert len(rows) == pack["count"]
    for row in rows:
        validate(row, expanded=True)
    total += len(rows)
assert total == index["total"] == 102819
assert len(positions) == 104213
assert len(ids) == 104214
print(f"Independent chess {chess.__version__}: {len(positions):,} unique positions, "
      f"{len(ids):,} IDs, {moves_checked:,} legal plies and {mate_positions:,} verified mate-tag rows; "
      "all pack hashes and the single historical duplicate alias verified.")
