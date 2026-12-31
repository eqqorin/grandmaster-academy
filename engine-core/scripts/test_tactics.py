"""Exercise the independent tactical data reader without loading a dataset."""
import unittest

from check_tactics import decode, sample


ROOK = bytes([0, 4, 16, 14, 8, 10])
SAME_FORK = bytes([0, 4, 16, 14, 9, 10])
QUEEN = bytes([0, 4, 16, 14, 8, 74])
SKEWER = bytes([2, 5, 8, 15, 9, 128])


class TacticalDataTests(unittest.TestCase):
    def test_material_and_key(self):
        for record, uci, kind in [(ROOK, "a3c2", "rook"), (QUEEN, "a3c2", "queen"),
                                  (SKEWER, "a2a1", "queen")]:
            with self.subTest(record=record):
                board, move, target = decode(record)
                self.assertTrue(board.is_legal(move))
                self.assertTrue(board.gives_check(move))
                self.assertEqual((move.uci(), target), (uci, kind))

    def test_reject_corrupt_records(self):
        for data in [ROOK[:5], ROOK[:5] + bytes([11]), SKEWER[:5] + bytes([192]),
                     ROOK[:4] + bytes([0, 10]), bytes([65]) + ROOK[1:]]:
            with self.subTest(record=data), self.assertRaises(ValueError):
                decode(data)

    def test_family_sampling(self):
        data = ROOK + SAME_FORK + QUEEN + SKEWER
        selected = sample(data, 3, 11)
        self.assertEqual(selected, sample(data, 3, 11))
        self.assertIn(QUEEN, selected)
        self.assertIn(SKEWER, selected)
        self.assertEqual(len({ROOK, SAME_FORK}.intersection(selected)), 1)
        for stream, size in [(data, 4), (data, 0), (data[1:], 2)]:
            with self.assertRaises(ValueError):
                sample(stream, size, 11)


if __name__ == "__main__":
    unittest.main()
