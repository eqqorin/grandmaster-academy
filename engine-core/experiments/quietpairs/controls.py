"""In-memory controls only. Do not read validation or test labels."""
import unittest
import numpy as np
import chess
from examples import key
from fit import change,design,errors,hand_score,report,robust


class Controls(unittest.TestCase):
    def test_mirrors(self):
        b=chess.Board()
        b.push_san('d4')
        self.assertEqual(key(b),key(b.mirror()))
        self.assertEqual(key(b),key(b.transform(chess.flip_horizontal)))
        c=b.copy()
        c.push_san('e5')
        self.assertNotEqual(key(b),key(c))

    def test_quantization(self):
        w=np.zeros((401,2),dtype=np.int32)
        delta=np.tile([100.,-100.],(396,1))
        moved=change(w,delta,1)
        self.assertTrue((moved[:5]==0).all())
        self.assertTrue((moved[5:373]==[40,-40]).all())
        self.assertTrue((moved[373:]==[16,-16]).all())
        m=np.array([[5,0,0,1],[5,0,0,-1]])
        self.assertEqual(hand_score(m,np.array([[17,0]])).tolist(),[3,-3])

    def test_paired_weights(self):
        m=np.zeros((80,9),dtype=np.int32)
        m[:,0]=24
        m[::2,8]=1
        y=np.tile([27,0],(40,1))
        y[0,0]=-600
        x,t,f=design(m,y)
        self.assertEqual(x.shape,(120,2))
        self.assertTrue((f[80:]==2).all())
        result=robust(x,t,f,16)
        self.assertTrue(20<result[0,0]<24)
        self.assertEqual(result[0,1],0)
        self.assertTrue((errors(y,y)==0).all())
        self.assertEqual(report(y,-y)['reversed'],1)
        self.assertEqual(report(y,y)['correct'],1)


if __name__=='__main__':
    unittest.main()
