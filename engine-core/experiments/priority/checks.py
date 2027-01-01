"""Deterministic controls for the conditional objective and board features."""
import unittest
import chess
import numpy as np
from fit import objective,stats,raw
from sampling import features,WIDTH,BOUND


class Model(unittest.TestCase):
    def test_sign_and_gradient(self):
        subset=(np.array([[0,2],[1,3],[1,2],[2,0],[1,1]]),np.array([0,2]),
                np.array([1,2]),np.array([2,3]))
        w=np.array([.75,-2.25,1.5,2.])
        _,grad=objective(w,2.,*subset)
        for i in range(len(w)):
            h=np.zeros_like(w)
            h[i]=1e-6
            diff=objective(w+h,2.,*subset)[0]-objective(w-h,2.,*subset)[0]
            self.assertAlmostEqual(diff/2e-6,grad[i],places=6)
        uniform,_=stats(np.zeros_like(w,dtype=np.int16),subset)
        self.assertAlmostEqual(uniform['top'],(.5+1/3)/2)
        self.assertAlmostEqual(uniform['rank'],1.75)
        self.assertAlmostEqual(uniform['loss'],np.log(6)/2)

    def test_bounds(self):
        for k in (1,-1):
            w=np.full(WIDTH,k*30000,dtype=np.int16)
            self.assertEqual(raw(w,np.arange(7).reshape(1,7))[0],k*BOUND)

    def test_fold(self):
        b=chess.Board('r3kb1r/pp1qpp1p/4b1p1/3pP3/2P3n1/NQ2B3/PP3PPP/3RKB1R b Kkq - 2 11')
        for m in b.legal_moves:
            if b.is_capture(m) or m.promotion:
                continue
            rev=chess.Move(m.from_square^56,m.to_square^56)
            self.assertTrue(b.mirror().is_legal(rev))
            self.assertEqual(features(b,m),features(b.mirror(),rev))
            self.assertLess(max(features(b,m)),WIDTH)
        self.assertEqual(features(b,b.parse_san('O-O-O'))[-1],1297)


if __name__=='__main__':
    unittest.main()
