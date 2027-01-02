import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

import chess

from archive_match import archive
from match_report import report, validate_search
from review_retries import collect_choices
from research_openings import exclude, fingerprint
from gauntlet import BOOK, configure, digest, play, suite, summarize


class Stub:
    def __init__(self, moves):
        self.moves = iter(moves)

    def play(self, board, *args, **kwargs):
        return type('Reply', (), dict(move=chess.Move.from_uci(next(self.moves)), info={}))()


class TestGauntlet(unittest.TestCase):
    def test_retries_share_the_same_forced_moves(self):
        case = dict(fen=chess.STARTING_FEN, round="1", move="d4", suggestion="e4")
        item = dict(fen=case["fen"], round="1", original="d4", reference="e4",
                    retries=[dict(limit=16000, play="e4"), dict(limit=120000, play="Nf3")])
        limits = [16000, 120000]
        b, plays, moves = collect_choices(case, [item, item], limits)
        self.assertEqual({b.san(m) for m in moves}, {"d4", "e4", "Nf3"})
        self.assertEqual(plays, [["e4", "Nf3"]] * 2)
        with self.assertRaisesRegex(ValueError, "order or identity"):
            collect_choices(case, [dict(item, round="2")], limits)
        with self.assertRaisesRegex(ValueError, "budgets"):
            collect_choices(case, [item], limits[::-1])
        for name in ("--", "e5", "e2e4"):
            item["retries"][0]["play"] = name
            with self.assertRaises(ValueError):
                collect_choices(case, [item], limits)

    def test_synthetic_book_and_exclusions(self):
        first = BOOK.read_text().split('[Event')[1]
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'openings.pgn'
            path.write_text('[Event' + first)
            _, b = suite(0, 1, path)[0]
            self.assertEqual(b, suite(0, 1)[0][1])
            prior = exclude([path])
            self.assertIn(fingerprint(b), prior)
            for _ in range(8):
                b.pop()
            self.assertIn(fingerprint(b), prior)
            self.assertEqual(len(prior), 2)
            path.write_text(path.read_text() * 2)
            with self.assertRaisesRegex(ValueError, 'duplicate'):
                suite(0, 2, path)
            path.write_text(path.read_text().replace('WhiteCP', 'Missing'))
            with self.assertRaisesRegex(ValueError, 'Invalid'):
                suite(0, 1, path)

    def test_reference_must_be_unlimited_and_at_maximum(self):
        settings = {}
        options = {
            'Threads': SimpleNamespace(default=2),
            'Skill Level': SimpleNamespace(type='spin', default=10, max=20),
            'UCI_LimitStrength': SimpleNamespace(type='check', default=True),
            'EvalFile': SimpleNamespace(default='reference.nnue'),
        }
        engine = SimpleNamespace(id={'name': 'Stockfish 19'}, options=options,
                                 configure=settings.update, ping=lambda: None)
        recorded = configure(engine, True)
        self.assertEqual(settings, {'Threads': 1, 'Skill Level': 20, 'UCI_LimitStrength': False})
        self.assertEqual(recorded['settings'], settings)
        self.assertEqual(recorded['network'], 'reference.nnue')
        self.assertIs(recorded['ponder'], False)
        with self.assertRaises(ValueError):
            configure(engine, False)
        engine.id['name'] = 'Unknown engine'
        with self.assertRaises(ValueError):
            configure(engine, True)
        engine.id['name'] = 'Stockfish 19'
        options['Skill Level'].max = 12
        with self.assertRaises(ValueError):
            configure(engine, True)
        del options['Skill Level']
        with self.assertRaises(ValueError):
            configure(engine, True)

    def test_mate_and_reversed_colors(self):
        for white in (0, 1):
            engines = [Stub(['f2f3', 'g2g4']), Stub(['e7e5', 'd8h4'])]
            result = play(engines[::1-2*white], chess.Board(), white, None)
            self.assertEqual(result['score'], white)
            self.assertEqual(result['termination'], 'CHECKMATE')

    def test_refuse_illegal_move(self):
        with self.assertRaises(ValueError):
            play([Stub(['a2a5']), Stub([])], chess.Board(), 0, None)

    def test_repetition_is_claimed_after_move(self):
        game = play([Stub(['g1f3', 'f3g1'] * 2), Stub(['g8f6', 'f6g8'] * 2)],
                    chess.Board(), 0, None)
        self.assertEqual(game['score'], 0.5)
        self.assertEqual(game['termination'], 'THREEFOLD_REPETITION')
        self.assertEqual([len(t) for t in game['elapsed_ms']], [4, 4])
        self.assertEqual(game['search'], [[None, None]] * 8)

    def test_search_trace_by_ply_with_second_engine_white(self):
        game = dict(white=1, nodes=[31, 20], depth=[2, 1],
                    search=[[5, 0], [31, 2], [15, 1]])
        validate_search(game, 3)
        for bad in ([], [[5, 0]], [[5, False], [31, 2], [15, 1]],
                    [[-1, 0], [31, 2], [21, 1]], [[5, 1], [31, 2], [15, 1]]):
            with self.assertRaises(ValueError):
                validate_search(dict(game, search=bad), 3)

    def test_archive_rejects_inconsistent_results_or_colors(self):
        index, opening = suite(0, 1)[0]
        header = dict(book_sha256=digest(BOOK), pairs=1, offset=0, jobs=1, engine_sha256=['a','b'], nodes=1000)
        row = dict(index=index, opening=' '.join(m.uci() for m in opening.move_stack),
                   engines=['A','B'], games=[])
        for white in (0, 1):
            # Return both knights to the same squares twice.
            players = [Stub(['f3g1', 'g1f3'] * 2), Stub(['c6b8', 'b8c6'] * 2)]
            row['games'].append(play(players[::1-2*white], opening, white, None))
        self.assertEqual(summarize([row])['pair_histogram'], [0, 0, 1, 0, 0])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'run.jsonl'

            def write_log():
                footer = dict(complete=True, **summarize([row]))
                path.write_text('\n'.join(map(json.dumps, [header, row, footer])))

            write_log()
            self.assertEqual(archive(path).count('[Event '), 2)
            alternate = Path(folder) / 'alternate.pgn'
            alternate.write_text(BOOK.read_text() + '\n')
            with self.assertRaisesRegex(ValueError, 'Wrong opening'):
                report(path, alternate)
            header.update(book_sha256=digest(alternate))
            write_log()
            self.assertEqual(report(path, alternate)['draws'], 2)
            header.update(book_sha256=digest(BOOK))
            header.update(nodes=None, ms=100, jobs=1, full_reference=True)
            row['engines'][1] = 'Stockfish 19'
            row['reference'] = dict(name='Stockfish 19', network='reference.nnue', ponder=False,
                                    settings={'Threads': 1, 'Skill Level': 20, 'UCI_LimitStrength': False})
            write_log()
            self.assertEqual(archive(path).count('[ReferenceSkill "20"]'), 2)
            verified = report(path)
            self.assertEqual(verified['pairs_tied'], 1)
            self.assertEqual(verified['score_percent'], 50)
            self.assertNotIn('zero_depth', verified)
            header.update(per_move_search=True)
            row['games'][0]['search'][0] = [0, 0]
            write_log()
            traced = report(path)
            self.assertEqual(traced['zero_depth'], [1, 0])
            self.assertEqual(traced['missing_depth'], [7, 8])
            self.assertEqual(traced['missing_nodes'], [7, 8])
            trace = row['games'][0].pop('search')
            write_log()
            with self.assertRaisesRegex(ValueError, 'Missing search'):
                report(path)
            row['games'][0]['search'] = trace
            times = row['games'][0]['elapsed_ms'][0]
            times.append(9.1)
            write_log()
            with self.assertRaises(ValueError):
                report(path)
            times.pop()
            for key, wrong in [('Threads', 2), ('Skill Level', 10), ('UCI_LimitStrength', True)]:
                settings = row['reference']['settings']
                old = settings[key]
                settings[key] = wrong
                write_log()
                with self.assertRaises(ValueError):
                    archive(path)
                settings[key] = old
            row['games'][0]['score'] = 1
            write_log()
            with self.assertRaises(ValueError):
                archive(path)
            row['games'][0].update(white=1, score=0.5)
            write_log()
            with self.assertRaises(ValueError):
                archive(path)
            path.write_text(json.dumps(header) + '\n' + json.dumps(row))
            with self.assertRaises(ValueError):
                archive(path)


if __name__ == '__main__':
    unittest.main()
