import json
from pathlib import Path
import tempfile
import unittest

import chess

from archive_match import archive
from gauntlet import BOOK, digest, play, suite, summarize


class Stub:
    def __init__(self, moves):
        self.moves = iter(moves)

    def play(self, board, *args, **kwargs):
        return type('Reply', (), dict(move=chess.Move.from_uci(next(self.moves)), info={}))()


class TestGauntlet(unittest.TestCase):
    def test_mate_and_reversed_colors(self):
        for white in (0, 1):
            engines = [Stub(['f2f3', 'g2g4']), Stub(['e7e5', 'd8h4'])]
            result = play(engines[::1-2*white], chess.Board(), white, None)
            self.assertEqual(result['score'], white)
            self.assertEqual(result['termination'], 'CHECKMATE')

    def test_refuse_illegal_move(self):
        with self.assertRaises(ValueError):
            play([Stub(['a2a5']), Stub([])], chess.Board(), 0, None)

    def test_repetition_is_claimed_after_move(self):
        game = play([Stub(['g1f3', 'f3g1'] * 2), Stub(['g8f6', 'f6g8'] * 2)],
                    chess.Board(), 0, None)
        self.assertEqual(game['score'], 0.5)
        self.assertEqual(game['termination'], 'THREEFOLD_REPETITION')
        self.assertEqual([len(t) for t in game['elapsed_ms']], [4, 4])

    def test_archive_rejects_inconsistent_results_or_colors(self):
        index, opening = suite(0, 1)[0]
        header = dict(book_sha256=digest(BOOK), pairs=1, offset=0, engine_sha256=['a','b'], nodes=1000)
        row = dict(index=index, opening=' '.join(m.uci() for m in opening.move_stack),
                   engines=['A','B'], games=[])
        for white in (0, 1):
            # Return both knights to the same squares twice.
            players = [Stub(['f3g1', 'g1f3'] * 2), Stub(['c6b8', 'b8c6'] * 2)]
            row['games'].append(play(players[::1-2*white], opening, white, None))
        self.assertEqual(summarize([row])['pair_histogram'], [0, 0, 1, 0, 0])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'run.jsonl'

            def write_log():
                footer = dict(complete=True, **summarize([row]))
                path.write_text('\n'.join(map(json.dumps, [header, row, footer])))

            write_log()
            self.assertEqual(archive(path).count('[Event '), 2)
            row['games'][0]['score'] = 1
            write_log()
            with self.assertRaises(ValueError):
                archive(path)
            row['games'][0].update(white=1, score=0.5)
            write_log()
            with self.assertRaises(ValueError):
                archive(path)
            path.write_text(json.dumps(header) + '\n' + json.dumps(row))
            with self.assertRaises(ValueError):
                archive(path)


if __name__ == '__main__':
    unittest.main()
