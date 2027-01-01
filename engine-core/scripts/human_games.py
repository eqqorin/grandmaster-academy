"""Run from repository root. Use --test for dependency-free checks."""
import collections
import contextlib
import io
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
import urllib.request

URL = "https://database.lichess.org/standard/lichess_db_standard_rated_2016-06.pgn.zst"
OUT = Path("study")
CORE = Path("engine-core")
QUIET = re.compile(r"([KQRBN]?)[a-h1-8]?([a-h])([1-8])")
CLEAN = re.compile(r"\{[^}]*\}|\d+\.+|[!?+#]")
TAG = re.compile(r'^\[(\w+) "([^"]*)"\]')
RESULTS = {"1-0", "0-1", "1/2-1/2"}


def games(lines):
    tags, body = {}, []
    for line in lines:
        if line.startswith("["):
            if line.startswith("[Event "):
                tags, body = {}, []
            match = TAG.match(line)
            if match:
                tags[match[1]] = match[2]
        elif line.strip():
            body.append(line.strip())
            if body[-1].split()[-1] in RESULTS:
                if (tags.get("Result") in RESULTS and "FEN" not in tags
                        and tags.get("Termination") == "Normal"
                        and all(tags.get(c+"Title") != "BOT" and
                                tags.get(c+"Elo", "").isdigit()
                                for c in ("White", "Black"))):
                    moves = CLEAN.sub(" ", " ".join(body)).split()
                    if moves[-1] == tags["Result"] and len(moves) >= 25 and "(" not in body[0]:
                        yield min(int(tags[c+"Elo"]) for c in ("White", "Black")), moves[:-1]
                body, tags = [], {}


def index(move, black):
    match = QUIET.fullmatch(move)
    if match:
        piece, file, rank = match.groups()
        square = (int(rank)-1)*8 + ord(file)-97
        return "PNBRQK".index(piece or "P")*64 + (square ^ (56 if black else 0))
    return None


def train(lines, target=2_000_000):
    counts = [[0]*384 for _ in range(2)]
    stats = collections.Counter()
    for rating, moves in games(lines):
        stats["games"] += 1
        strong = int(rating >= 2000)
        stats["strong" if strong else "reference"] += 1
        for ply in range(12, min(len(moves), 60)):
            k = index(moves[ply], ply % 2)
            if k is not None:
                counts[strong][k] += 1
        if stats["games"] % 100000 == 0:
            print(dict(stats), flush=True)
        if stats["games"] == target:
            break
    if stats["games"] != target or not all(map(sum, counts)):
        raise ValueError(dict(stats))
    # Within each piece, compare strong-player frequency with the pool.
    weights = []
    for offset in range(0, 384, 64):
        low, high = [row[offset:offset+64] for row in counts]
        norm = (sum(low)+6400)/(sum(high)+6400)
        for a, b in zip(low, high):
            ratio = (b+100)/(a+100)*norm
            weights.append(max(-16, min(16, round(12*math.log2(ratio)))) if b >= 100 else 0)
    stats["quiet_moves"] = sum(map(sum, counts))
    return weights, dict(stats), counts


def patch(source, weights):
    marker = "self.history[b.side][code as usize]"
    if source.count(marker) != 1 or len(weights) != 384:
        raise ValueError("Unexpected Crownforge source or table size")
    return source.replace(marker, marker +
        " + HUMAN[mv.kind * 64 + (mv.to ^ (56 * b.side))]") + \
        "\nconst HUMAN: [i32; 384] = " + json.dumps(weights) + ";\n"


def build(weights):
    src = CORE/"src/search.rs"
    original = src.read_bytes()
    modified = patch(original.decode(), weights)
    (OUT/"search.rs").write_text(modified)
    binary = CORE/"target/release/uci"
    shutil.copy2(binary, OUT/"baseline")
    try:
        src.write_text(modified)
        for args in (["test", "--lib"], ["build", "--release", "--bin", "uci"]):
            subprocess.run(["cargo", *args, "--locked", "--manifest-path",
                            str(CORE/"Cargo.toml")], check=True)
        shutil.copy2(binary, OUT/"candidate")
    finally:
        src.write_bytes(original)


def match():
    import chess
    import chess.engine
    import chess.pgn
    # Fixed before training. Smoke test only. Play both colors from each start.
    starts = ["", "e4 c5 Nf3 d6", "d4 Nf6 c4 e6", "Nf3 d5 g3 c6"]
    with contextlib.ExitStack() as stack:
        engines = {n: stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(OUT/n)))
                   for n in ("candidate", "baseline", "stockfish")}
        sf = engines["stockfish"]
        print(sf.id)
        if not sf.id["name"].startswith("Stockfish 19"):
            raise ValueError(sf.id)
        sf.configure({"Threads": 1, "Skill Level": 20, "UCI_LimitStrength": False})
        for opponent in ("baseline", "stockfish"):
            for opening in starts:
                for white, black in [("candidate", opponent), (opponent, "candidate")]:
                    board = chess.Board()
                    for san in opening.split():
                        board.push_san(san)
                    token = object()
                    while not board.is_game_over(claim_draw=True):
                        engine = engines[white if board.turn else black]
                        result = engine.play(board, chess.engine.Limit(time=0.2), game=token)
                        if result.move not in board.legal_moves:
                            raise ValueError("Illegal move")
                        board.push(result.move)
                    game = chess.pgn.Game.from_board(board)
                    game.headers.update(White=white, Black=black, Result=board.result(claim_draw=True))
                    print(white, black, opening, game.headers["Result"], flush=True)
                    with (OUT/"games.pgn").open("a") as f:
                        print(game, file=f, end="\n\n")


def test():
    assert index("Nf3", False) == index("Nf6", True) == 85
    assert index("e4", False) == 28 and index("Rae1", False) == 196
    assert all(index(m, True) is None for m in ("Nxe5", "O-O", "a1=Q"))
    header = '[Event "Rated"]\n[WhiteElo "2100"]\n[BlackElo "2050"]\n[Termination "Normal"]\n[Result "1-0"]\n'
    body = "1. e4 { [%eval 0.2] } e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5\n7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. c4 c6 12. Nc3 Qc7 1-0\n"
    data = header+'[BlackTitle "BOT"]\n'+body+(header+body)*120+header.replace("2050","1500")+body
    assert len(list(games(io.StringIO(data)))) == 121
    weights, stats, _ = train(io.StringIO(data), 121)
    assert stats["strong"] == 120 and stats["quiet_moves"] == 121*11
    assert max(weights) > 0 and len(weights) == 384
    print("Training checks passed")


if __name__ == "__main__":
    test()
    if "--match" in sys.argv:
        match()
    elif "--test" not in sys.argv:
        import zstandard
        OUT.mkdir(exist_ok=True)
        if (OUT/"games.pgn").exists():
            raise FileExistsError("Archive prior games before repeating")
        with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "GM-Academy-Crownforge-Research/1.0", "Accept-Encoding": "identity"}), timeout=90) as response:
            stream = io.BufferedReader(response)
            print(response.status, response.headers.get("Content-Type"), stream.peek(8)[:8].hex(), response.url)
            if stream.peek(8).startswith(b"[Event "):
                weights, stats, counts = train(io.TextIOWrapper(stream))
            else:
                with zstandard.ZstdDecompressor().stream_reader(stream, read_across_frames=True) as raw:
                    weights, stats, counts = train(io.TextIOWrapper(raw))
        print(stats)
        (OUT/"training.json").write_text(json.dumps(dict(url=URL, stats=stats,
                                                       weights=weights, counts=counts)))
        build(weights)
        if "--train" not in sys.argv:
            match()
