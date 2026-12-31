import json
import math
import unittest

import torch
from train_nnue import K, MAGIC, NET_SIZE, NNUE, parse

WHITE = "4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1"
BLACK = "4k3/3q4/8/8/8/8/8/4K3 b - - 0 1"


class TrainerTests(unittest.TestCase):
    def test_perspectives_and_blend(self):
        a = parse(f"{WHITE} | 260 | 1-0")
        b = parse(f"{BLACK} | -260 | 0-1")
        self.assertEqual(a[1:], b[1:])
        self.assertAlmostEqual(a[2], .7 / (1 + math.exp(-260*K)) + .3)
        academy = {"fen": BLACK, "score_cp": 260, "game_result": "0-1",
                   "engine": "Stockfish 19 Lite", "multi_pv": 1, "mate_in": None}
        self.assertEqual(parse(json.dumps(academy), "stm")[1:], b[1:])
        academy["game_result"] = None
        teacher = parse(json.dumps({"sample": academy}), "stm")
        self.assertAlmostEqual(teacher[2], 1 / (1 + math.exp(-260*K)))
        self.assertFalse(teacher[3])
        self.assertIsNone(parse(json.dumps(dict(academy, multi_pv=2))))
        self.assertIsNone(parse(json.dumps(dict(academy, mate_in=1))))
        self.assertIsNone(parse(json.dumps(dict(academy, engine="GMA"))))

    def test_formats_and_invalid_rows(self):
        self.assertEqual(parse(json.dumps({"fen": WHITE, "stockfish_cp": 0, "result": .5}))[2], .5)
        self.assertEqual(parse(f"{WHITE} | 0 | *")[2:], (.5, False))
        for line in ["bad | 0 | 1", f"{WHITE} | nan | 1", f"{WHITE} | 2 | z"]:
            with self.assertRaises((ValueError, KeyError)):
                parse(line)

    def test_export_and_training_step(self):
        model = NNUE()
        blob = model.export()
        self.assertEqual(len(blob), NET_SIZE)
        self.assertTrue(blob.startswith(MAGIC))
        ids = torch.tensor([parse(f"{WHITE} | 200 | 1")[1]])
        before = model.ft.weight.detach().clone()
        optimizer = torch.optim.AdamW(model.parameters(), lr=.003, weight_decay=0.)
        model(ids).sum().backward()
        model.mask_prior()
        optimizer.step()
        self.assertTrue(torch.equal(before[:2], model.ft.weight[:2]))
        self.assertFalse(torch.equal(before[2:], model.ft.weight[2:]))


if __name__ == "__main__":
    torch.set_num_threads(1)
    unittest.main()
