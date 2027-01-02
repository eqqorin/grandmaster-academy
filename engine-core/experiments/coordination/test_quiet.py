"""Independent end-to-end checks of the quiet mate record format."""
import unittest

from check_quiet import board, decode, forces, select


SAMPLE = bytes([56, 40, 11, 35, 10]) + b'd2b4' + bytes([4])
KING = bytes([58, 40, 19, 37, 45]) + b'a6b6' + bytes([1])


class QuietMates(unittest.TestCase):
    def test_promotions(self):
        pos, key = decode(SAMPLE)
        self.assertEqual(pos.san(key), 'Qb4')
        pos.push(key)
        self.assertEqual({pos.san(m) for m in pos.legal_moves}, {'c1=R', 'c1=Q', 'c1=N', 'c1=B'})

    def test_king_key(self):
        pos, key = decode(KING)
        self.assertEqual(pos.san(key), 'Kb6')
        self.assertEqual(forces(pos, key), 1)

    def test_corruption(self):
        for record in [SAMPLE[:5]+b'd2c2'+SAMPLE[-1:], SAMPLE[:-1]+bytes([3]), KING[:-1]]:
            with self.assertRaises(ValueError):
                decode(record)
        for stream in [SAMPLE+SAMPLE, KING+SAMPLE, KING[:-1]]:
            with self.assertRaises(ValueError):
                select(stream, 1, 42)
        with self.assertRaises(ValueError):
            board(bytes([56, 40, 11, 27, 49]))


if __name__ == '__main__':
    unittest.main()
