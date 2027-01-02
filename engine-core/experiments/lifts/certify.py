"""Check every reported mate against every legal first move with python-chess."""
from pathlib import Path
import json

import chess

HERE=Path(__file__).resolve().parent


def reply(board,m):
    board.push(m)
    try:
        return board.is_checkmate()
    finally:
        board.pop()


def strategy(board,key):
    board.push(key)
    try:
        if board.is_checkmate():
            return []
        defenses = list(board.legal_moves)
        if not defenses:
            return None
        for move in defenses:
            board.push(move)
            try:
                if not any(reply(board,last) for last in list(board.legal_moves)):
                    return None
            finally:
                board.pop()
        return defenses
    finally:
        board.pop()


def certify(item,material):
    b=chess.Board(item["fen"])
    if not b.is_valid() or b.is_check() or b.turn!=chess.WHITE or b.castling_rights or b.ep_square:
        raise ValueError("Bad diagram")
    if b.piece_map()!={sq:chess.Piece.from_symbol(p) for sq,p in zip(item["squares"],material,strict=True)}:
        raise ValueError("Material")
    moves = list(b.legal_moves)
    key = b.parse_uci(item["key"])
    if b.gives_check(key) or b.is_capture(key) or b.piece_type_at(key.from_square)!=chess.ROOK:
        raise ValueError("Key is not a quiet rook move")
    solutions={m:answers for m in moves if (answers:=strategy(b,m)) is not None}
    if list(solutions)!=[key] or not solutions[key]:
        raise ValueError("Shorter or ambiguous mate")
    if set(item["answer"])!={m.uci() for m in solutions[key]}:
        raise ValueError("Missing reply")
    b.push(key)
    for defense,finish in item["answer"].items():
        b.push_uci(defense)
        if not reply(b,b.parse_uci(finish)):
            raise ValueError("Bad certificate")
        b.pop()
    return len(moves),len(solutions[key])


def verify():
    shards=json.loads((HERE/"diagrams.json").read_text())
    if [s["bk"] for s in shards]!=[56,57,58,59]:
        raise ValueError("Missing shard")
    variants=json.loads((HERE/"defenders.json").read_text())
    if [s['piece'] for s in variants]!=list('pnbrq'):
        raise ValueError("Missing extras")
    seen=set()
    first=branches=0
    root={tuple(row["squares"]) for part in shards for row in part["records"]}
    for part in shards+variants:
        extra=part.get("piece","")
        for item in part["records"]:
            if extra and tuple(item['squares'][:5]) not in root:
                raise ValueError("No starting diagram")
            key=item["fen"].split()[0]
            if key in seen:
                raise ValueError("Repeated board")
            seen.add(key)
            n,d=certify(item,"kKQRp"+extra)
            first+=n
            branches+=d
    return dict(placements=sum(s["placements"] for s in shards),legal=sum(s["legal"] for s in shards),
                extra_placements=sum(s["placements"] for s in variants),extra_legal=sum(s["legal"] for s in variants),
                unique=len(seen),first_moves=first,defenses=branches)


if __name__=="__main__":
    print(json.dumps(verify(),indent=2))
