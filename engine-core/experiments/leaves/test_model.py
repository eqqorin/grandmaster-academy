import unittest
import numpy as np
import model as m


class Calibration(unittest.TestCase):
    def test_truncation(self):
        np.testing.assert_array_equal(m.truncate(np.arange(-25, 26)), [int(i/24) for i in range(-25, 26)])

    def test_signed_leaf_and_offset(self):
        features = np.zeros((2, 35), dtype=np.int64)
        # q, parity, search evaluation, hand evaluation, phase, mg, eg, terms...
        features[:, :8] = [[-18, -1, 18, 10, 12, 14, 6, 1],
                           [3, 1, 3, -2, 24, -2, 5, -1]]
        d = np.zeros((28, 2), dtype=np.int64)
        d[0] = (2, 8)
        np.testing.assert_array_equal(m.predict(features, d), [[-23, 1]])

    def test_clip(self):
        seed = np.ones((28, 2), dtype=np.int64)
        seed[2] = [-5, 0]
        trial = m.quantize(seed, np.full(seed.shape, 20.), 1)
        self.assertEqual(trial[2].tolist(), [0, 0])
        self.assertEqual(trial[:, 0].tolist()[14:19], [3, 3, 3, 3, 9])
        self.assertEqual(trial[-5:, 0].tolist(), [3] * 5)
        self.assertTrue(np.all(m.quantize(seed, -20 * seed, 1) == 0))

    def test_robust_loss(self):
        np.testing.assert_array_equal(m.huber(np.array([-100, -80, 0, 20])), [4800, 3200, 0, 200])
        self.assertEqual(m.loss(np.array([[40, -40]]))[0], 8000)

    def test_ridge(self):
        x = np.eye(56)
        y = np.ones(56)
        d = m.solve(x, y, np.ones(56), 64)
        np.testing.assert_allclose(d, np.ones((28, 2)) / 65)


if __name__ == '__main__':
    unittest.main()
