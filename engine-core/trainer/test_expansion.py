from types import SimpleNamespace
import unittest

import chess
import numpy as np
import torch

from compare_corrections import adjusted
from fit_pressure import fit, tapered
from train_residual import batch, features, half_score, sparse_row

from label_games import candidates, canonical_input, extend, partition


class ExpansionTests(unittest.TestCase):
    def setUp(self):
        b = chess.Board()
        self.keys = ["a", "b", "c"]
        self.args = SimpleNamespace(nodes=3200, seed=62471)
        self.header = dict(teacher="known", nodes=3200, seed=62471, openings=self.keys)
        self.rows = []
        for i, move in enumerate(["e4", "e5", "Nc3"]):
            b.push_san(move)
            self.rows.append([partition(i), i, b.fen(), 10])
        self.footer = dict(complete=True, counts=dict(train=1, valid=1, test=1))

    def verify(self):
        return extend(iter([self.header, *self.rows, self.footer]), self.keys, "known", self.args)

    def test_keeps_partitions_and_rejects_mixed_sources(self):
        rows, inputs, counts = self.verify()
        self.assertEqual(rows, self.rows)
        self.assertEqual(len(inputs), 3)
        self.assertEqual(counts, self.footer["counts"])
        self.header["nodes"] += 1
        with self.assertRaisesRegex(ValueError, "Mismatched"):
            self.verify()
        self.header["nodes"] -= 1
        self.rows[0][0] = "train"
        with self.assertRaisesRegex(ValueError, "Invalid original"):
            self.verify()

    def test_reflected_input_and_missing_rows_are_rejected(self):
        self.footer["counts"]["train"] = 2
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            self.verify()
        self.rows[2][2] = chess.Board(self.rows[0][2]).mirror().fen()
        with self.assertRaisesRegex(ValueError, "duplicate"):
            self.verify()

    def test_comparison_uses_rust_rounding_and_caps(self):
        self.assertEqual(adjusted(100, -3), 99)
        self.assertEqual(adjusted(-700, 3), -699)
        self.assertEqual(adjusted(701, 100), 701)

    def test_tapered_regression_and_weight_bounds(self):
        feat = np.array([[1], [1], [-1], [-1]])
        x = tapered(feat, np.array([0, 24, 0, 24]))
        y = np.array([9, 80, -9, -80])
        self.assertEqual(fit(x, np.zeros(4), y, .001).tolist(), [24, 9])

    def test_signed_half_adjustments_preserve_training_derivative(self):
        x = torch.tensor([-3., -2., -1., 0., 1., 2., 3.], requires_grad=True)
        result = half_score(x)
        self.assertEqual(result.tolist(), [-1., -1., 0., 0., 0., 1., 1.])
        result.sum().backward()
        self.assertEqual(x.grad.tolist(), [.5] * 7)

    def test_sparse_batch_recreates_original_network_input(self):
        for fen in (chess.STARTING_FEN, "6k1/5ppp/8/3P4/8/8/5PPP/6K1 b - -"):
            ids, _ = features(fen)
            packed = sparse_row(ids)
            self.assertEqual(len(packed), 64)
            data = torch.from_numpy(np.frombuffer(packed, dtype=np.int16).copy())
            dense = torch.zeros(768)
            dense[list(ids)] = 1
            self.assertTrue(torch.equal(batch(data[None])[0], dense))
        with self.assertRaises(ValueError):
            sparse_row((768,))

    def test_branches_are_legal_quiet_and_repeatable(self):
        b = chess.Board()
        for move in ("e4", "e5", "Nf3", "Nc6", "Bc4"):
            b.push_san(move)
        rows = [(chess.STARTING_FEN, b.move_stack.copy())]
        b.pop()
        chosen = list(candidates(rows, 317, 4))
        self.assertEqual(len(chosen), 5)
        self.assertEqual(chosen[0], b)
        self.assertEqual(chosen, list(candidates(rows, 317, 4)))
        self.assertEqual(len(set(map(canonical_input, chosen))), 5)
        for pos in chosen:
            self.assertTrue(pos.is_valid())
            self.assertFalse(pos.is_check())
            self.assertEqual(len(pos.piece_map()), 32)


if __name__ == "__main__":
    unittest.main()
