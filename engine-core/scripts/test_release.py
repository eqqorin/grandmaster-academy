import io
import json
import unittest
import chess
from mix import mix
from sprt import verify, NAMES


class ReleaseTests(unittest.TestCase):
    def test_mix(self):
        positions = []
        board = chess.Board()
        for move in list(board.legal_moves):
            board.push(move)
            positions.append(board.fen())
            board.pop()
        live = io.StringIO(''.join(f'{i+1},{fen},-100,20,1-0\n'
                                   for i, fen in enumerate(positions[:4])))
        anchor = io.StringIO(''.join(f'{fen} | 1 | *\n' for fen in positions))
        rows, meta = mix(live, anchor, lambda board: 81, 0)
        self.assertEqual(meta, {'cursor':3, 'live':3, 'anchor':7})
        self.assertEqual(len(set(row.split(' | ')[0] for row in rows)), 10)
        self.assertEqual(sum(row.endswith(' | 81 | 1-0') for row in rows), 3)
        with self.assertRaises(ValueError):
            mix([], [], lambda board: 0)

    def test_gate(self):
        start = dict(event='tournament_started', schema=1, engines=NAMES, sprt=True, resumed=False)
        events = [start]
        for i in range(2):
            events.extend([dict(event='game_started', game=i, white=NAMES[i], black=NAMES[1-i],
                                opening=['m']*16),
                           dict(event='game_finished', game=i, result='1-0', termination='normal', reason='mate')])
        finish = dict(event='tournament_finished', reason='sprt_h1', resumable=False)
        self.assertEqual(verify(map(json.dumps, events+[finish])), 2)
        cases = [events, [start,finish], events+[finish,finish],
                 [dict(start, engines=NAMES[::-1]), *events[1:], finish],
                 [*events[:-1], dict(events[-1], termination='disconnect'), finish]]
        for reason in ['sprt_h0','interrupted','error','completed','H1']:
            cases.append(events+[dict(finish,reason=reason)])
        for sample in cases:
            with self.assertRaises(ValueError):
                verify(map(json.dumps, sample))


if __name__ == '__main__':
    unittest.main()
