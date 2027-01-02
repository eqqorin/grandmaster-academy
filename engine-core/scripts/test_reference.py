"""Regression tests against a finished, previously archived native match."""
import json
from pathlib import Path
import unittest

import chess
import chess.pgn

from gauntlet import suite
from verify_reference import check_game, check_match


class ReferenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1] / "experiments"
        cls.book = root / "expansion" / "development.pgn"
        cls.games = root / "perspectives" / "correct-external.pgn"
        cls.info = json.loads(cls.games.with_name("matches.json").read_text())["correct-external"]
        index, cls.start = suite(cls.info["offset"], 1, cls.book)[0]
        cls.number = index + 1

    def read(self):
        with self.games.open() as src:
            return chess.pgn.read_game(src)

    def check(self, game):
        return check_game(game, self.start, self.number, self.info, self.info["reference"])

    def test_terminal_board_and_identity(self):
        game = self.read()
        color, points, board = self.check(game)
        self.assertEqual(color, chess.WHITE)
        self.assertTrue(board.is_checkmate())
        self.assertEqual(points, 0)
        # Invert players in this local fixture to exercise the winning branch.
        game.headers["White"], game.headers["Black"] = game.headers["Black"], game.headers["White"]
        self.assertEqual(self.check(game)[1], 2)
        game.headers["Black"] = "Another candidate"
        with self.assertRaisesRegex(ValueError, "identity"):
            self.check(game)

    def test_reject_wrong_settings_and_results(self):
        for field, bad in (("ReferenceSkill", "19"), ("Ponder", "true"), ("MoveTimeMs", "200"),
                           ("NodesPerMove", "1000"), ("Result", "1-0"), ("ReferenceLimitStrength", "true")):
            game = self.read()
            game.headers[field] = bad
            with self.assertRaises(ValueError):
                self.check(game)
        game = self.read()
        game.end().parent.remove_variation(0)
        with self.assertRaisesRegex(ValueError, "terminal"):
            self.check(game)

    def test_verify_counts_and_reject_incomplete_match(self):
        def verify(**change):
            return check_match(self.games, {**self.info, **change}, self.book,
                               self.info["hashes"][1], self.info["reference"])
        outcome = verify()
        self.assertEqual((outcome["pairs"], outcome["wins"], outcome["losses"]), (6, [], 12))
        for change in (dict(complete=False), dict(pgn_sha256="0"*64), dict(opening_pairs=5),
                       dict(wins=1), dict(points=1), dict(jobs=2)):
            with self.assertRaises(ValueError):
                verify(**change)


if __name__ == "__main__":
    unittest.main()
