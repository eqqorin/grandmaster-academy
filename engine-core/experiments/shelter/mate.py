"""Exhaustively check the gained mate in three, independently of both engines."""
import json
from pathlib import Path

import chess


def finish(board):
    for move in list(board.legal_moves):
        if board.gives_check(move):
            board.push(move)
            mate = board.is_checkmate()
            board.pop()
            if mate:
                return board.san(move)
    return None


def in_two(board):
    for move in list(board.legal_moves):
        board.push(move)
        lines = {}
        for reply in list(board.legal_moves):
            board.push(reply)
            last = finish(board)
            board.pop()
            if not last:
                break
            lines[board.san(reply)] = last
        else:
            if lines or board.is_checkmate():
                board.pop()
                return dict(move=board.san(move),responses=lines)
        board.pop()
    return None


def prove(board):
    solutions, escapes = {}, {}
    for key in list(board.legal_moves):
        san = board.san(key)
        board.push(key)
        tree = {}
        for reply in list(board.legal_moves):
            defense = board.san(reply)
            board.push(reply)
            continuation = in_two(board)
            board.pop()
            if not continuation:
                escapes[san] = defense
                break
            tree[defense] = continuation
        else:
            if tree or board.is_checkmate():
                solutions[san] = tree
            else:
                escapes[san] = 'stalemate'
        board.pop()
    return solutions, escapes


def analyze():
    source = Path(__file__).resolve().parent/'retest-20000.json'
    case, = [x for x in json.loads(source.read_text())['changes'] if x['id']=='0C79A']
    b = chess.Board(case['fen'])
    if not b.is_valid() or b.turn!=chess.WHITE or in_two(b):
        raise ValueError('Changed test or shorter mate')
    winning, escapes = prove(b)
    control,trial = case['chosen']
    if list(winning)!=[case['answer']] or trial not in winning or control not in escapes:
        raise ValueError('Unexpected result')
    return dict(case=case['id'],position=b.fen(),shortest=3,legal=b.legal_moves.count(),
                strategy=winning,defense_against_other_keys=escapes)


if __name__=='__main__':
    print(json.dumps(analyze(),indent=2))
