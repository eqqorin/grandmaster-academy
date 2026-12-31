from types import SimpleNamespace
import unittest

import chess
import numpy as np
import torch

from compare_corrections import adjusted, summarize_groups
from fit_pressure import fit, tapered
from train_residual import Correction, batch, features, half_score, sparse_row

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

    def test_followup_checks_previous_sampling_parameters(self):
        prior = dict(original_groups=2, branches=4)
        rows = [{**self.header, **prior}, *self.rows, self.footer]
        data, _, _ = extend(iter(rows), self.keys, "known", self.args, prior)
        self.assertEqual(data, self.rows)
        for wrong in (None, dict(original_groups=2, branches=5), dict(original_groups=1, branches=4)):
            with self.assertRaisesRegex(ValueError, "Mismatched"):
                extend(iter(rows), self.keys, "known", self.args, wrong)

    def test_opposite_view_swaps_pieces_and_ranks_but_not_files(self):
        model = Correction(dual=True)
        self.assertEqual(len(model.export()), 49356)
        self.assertTrue(model.export().startswith(b"GMADEL02"))
        reverse = model.opposite
        self.assertTrue(torch.equal(reverse[reverse], torch.arange(768)))
        b = chess.Board("r2qkbnr/3p1ppp/p1b1p3/8/NpnBP3/3B1N2/PP3PPP/R2Q1RK1 b kq - 7 13")
        first = torch.tensor(features(b.fen())[0])
        b.turn = not b.turn
        second = torch.tensor(features(b.fen())[0])
        self.assertTrue(torch.equal(reverse[first].sort().values, second))

    def test_dual_head_reads_both_views_before_rounding_and_clamping(self):
        model = Correction(dual=True)
        with torch.no_grad():
            for p in model.parameters():
                p.zero_()
            # Each side has a rook at relative a1. A single forward pass
            # must use both clipped activations before dividing by 64.
            unit = 3 * 64
            model.ft.weight[0, unit] = 1.0
            model.head.weight[0, 0] = 1 / 256
            model.head.weight[0, 32] = -2 / 256
            row = torch.zeros(1, 768)
            row[0, unit] = 1
            self.assertEqual(model(row).item(), 2)
            row[0, model.opposite[unit]] = 1
            self.assertEqual(model(row).item(), -2)
            model.head.weight.fill_(4)
            self.assertEqual(model(row).item(), 112)
            model.head.weight.fill_(-4)
            self.assertEqual(model(row).item(), -112)

    def test_row_and_opening_weights_can_disagree(self):
        scores = summarize_groups({0: [1, 2, 0, 10], 10: [1, 0, 1, 1]})
        self.assertEqual(scores["positions"], 11)
        self.assertEqual(scores["groups_better_than_old"], 1)
        self.assertLess(scores["mse"]["expanded"], scores["mse"]["old"])
        self.assertGreater(scores["equal_group_mse"]["expanded"], scores["equal_group_mse"]["old"])
        with self.assertRaisesRegex(ValueError, "nonempty"):
            summarize_groups({0: [0, 0, 0, 0]})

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
