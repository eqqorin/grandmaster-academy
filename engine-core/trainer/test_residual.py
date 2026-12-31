import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import chess
import chess.engine
import torch

from check_correction import verify
from label_games import settled
from train_residual import Correction, features, load


class ResidualTests(unittest.TestCase):
    def test_settle_only_forced_sequence_preserves_white_pov(self):
        board = chess.Board()
        board.push_san("e4")
        board.push_san("d5")
        moves = [chess.Move.from_uci(x) for x in ("e4d5", "d8d5", "b1c3")]
        score = chess.engine.PovScore(chess.engine.Cp(-65), chess.BLACK)
        expected = board.copy()
        expected.push(moves[0])
        expected.push(moves[1])
        self.assertEqual(settled(board.copy(), dict(score=score, pv=moves)),
                         (expected.fen(), 65))
        self.assertIsNone(settled(board.copy(), dict(score=score, pv=moves[:2])))
        with self.assertRaises(ValueError):
            settled(board.copy(), dict(score=score, pv=[moves[1]]))

    def test_no_color_reversed_or_group_leakage(self):
        b = chess.Board()
        b.push_san("Nf3")
        self.assertEqual(features(b.fen())[0], features(b.mirror().fen())[0])
        with tempfile.TemporaryDirectory() as folder:
            src = Path(folder) / "rows"
            for second, group, error in [(b.mirror(), 1, "duplicate"), (chess.Board(), 0, "overlap")]:
                records = [{"openings": ["a", "b"]}, ["train", 0, b.fen(), 0],
                           ["test", group, second.fen(), 5], {"complete": True}]
                src.write_text("".join(json.dumps(row) + "\n" for row in records))
                with self.assertRaisesRegex(ValueError, error):
                    load(src, Path("unused"))

    def test_rounding_cap_and_layout(self):
        model = Correction()
        with torch.no_grad():
            model.head.weight.zero_()
            for n, expected in [(32, 1), (-32, -1), (31, 0), (9000, 112), (-9000, -112)]:
                model.head.bias.fill_(n/32768)
                self.assertEqual(model(torch.zeros(1, 768)).item(), expected)
            self.assertEqual(len(model.export()), 49292)
            self.assertTrue(model.export().startswith(b"GMADEL01"))

    def test_parity_rejects_missing_or_incorrect_scores(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "parity"
            path.write_text(json.dumps([chess.STARTING_FEN, 0, -3]) + "\n")
            with patch("check_correction.subprocess.run") as run:
                for line in ("", "0 3", "1 -3"):
                    run.return_value.stdout = line
                    with self.assertRaises(ValueError):
                        verify(Path("probe"), path)
                run.return_value.stdout = "0 -3"
                self.assertEqual(verify(Path("probe"), path), 1)


if __name__ == "__main__":
    torch.set_num_threads(1)
    unittest.main()
