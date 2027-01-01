"""Reproduce the ninth game and retry the critical position against the same reference."""
from argparse import ArgumentParser
from contextlib import ExitStack
import io
import json
from pathlib import Path

import chess
import chess.engine
import chess.pgn
from diagnose import HERE, SOURCE, STOCKFISH, analyze, configure, digest, games, position
from gauntlet import play
from match_report import validate_search

LIMIT = 20_000
BUDGETS = [10_000, 20_000, 50_000, 100_000, 150_000, 250_000]


def choices(engine, board):
    results = []
    for budget in BUDGETS:
        answer = engine.play(board, chess.engine.Limit(nodes=budget), game=object(),
                             info=chess.engine.INFO_ALL)
        info = answer.info
        if answer.move != info['pv'][0] or info['nodes'] > budget:
            raise ValueError('Invalid response')
        results.append(dict(limit=budget, nodes=info['nodes'], depth=info['depth'],
                            move=board.san(answer.move), line=board.variation_san(info['pv'])))
    return results


def pgn(start, version, result):
    final = start.copy()
    history = result['moves'].split()
    validate_search(result, len(history))
    for move in history:
        if final.is_game_over() or final.is_repetition(3) or final.is_fifty_moves():
            raise ValueError('Played past a terminal position')
        final.push_uci(move)
    outcome = final.outcome()
    if outcome is None and not (final.is_fifty_moves() or final.is_repetition(3)):
        raise ValueError('Unfinished game')
    score = outcome.result() if outcome else '1/2-1/2'
    if result['score'] != {'1/2-1/2': 0.5, '1-0': 1, '0-1': 0}[score]:
        raise ValueError('Wrong result')
    game = chess.pgn.Game.from_board(final)
    game.headers.update(Event='Crownforge back rank exercise', White='Crownforge ' + version,
                        Black='Stockfish 19', Result=score, NodesPerMove=str(LIMIT),
                        ReplayedPlies=str(start.ply()), Termination=result['termination'])
    node = game
    for _ in start.move_stack:
        node = node.next()
    node.comment = 'Engine play starts here. Earlier moves reproduce the archived game.'
    parsed = chess.pgn.read_game(io.StringIO(str(game)))
    if parsed.errors or list(parsed.mainline_moves()) != final.move_stack:
        raise ValueError('PGN round trip failed')
    return str(game)


def retry(paths, output):
    hashes = [digest(path) for path in paths]
    with SOURCE.open() as stream:
        prior, reference = json.loads(stream.readline())['engine_sha256']
    if [hashes[0], hashes[2]] != [prior, reference] or reference != STOCKFISH or len(set(hashes)) != 3:
        raise ValueError('Unexpected engines')
    _, opening, moves, white = next(g for g in games() if g[0] == 9)
    row = next(r for r in map(json.loads, (HERE / 'losses.jsonl').read_text().splitlines())
               if r['game'] == 9)
    case, = row['checks']
    start = position((opening + moves)[:case['ply'] - 1])
    if not white or start.fen() != case['fen'] or start.ply() != 38:
        raise ValueError('Decision history mismatch')
    data, records = [], []
    with ExitStack() as stack:
        a, b, sf = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve())))
                    for p in paths]
        settings = configure(sf, True)
        for version, engine in [('prior', a), ('trial', b)]:
            configure(engine)
            answers = choices(engine, start)
            standalone = choices(engine, chess.Board(start.fen()))
            result = play([engine, sf], start, 0, chess.engine.Limit(nodes=LIMIT))
            first = start.parse_uci(result['moves'].split()[0])
            if start.san(first) != next(x['move'] for x in answers if x['limit'] == LIMIT):
                raise ValueError('First choice changed on replay')
            print(version, [x['move'] for x in answers], result['score'], result['termination'], flush=True)
            records.append(pgn(start, version, result))
            cp, pv = analyze(sf, start, 1_000_000, first)
            data.append(dict(version=version, history=answers, standalone=standalone,
                             forced_cp=cp, line=start.variation_san(pv[:10]), **result))
        refutations = []
        board = start.copy()
        for token in 'Bxb6 axb6 Rxa8 Rxa8 Rxe5 Ra1 Re1'.split():
            board.push_san(token)
        for reply in sf.analyse(board, chess.engine.Limit(nodes=400_000), game=object(), multipv=3):
            refutations.append(dict(cp_white=reply['score'].white().score(mate_score=5000),
                                    line=board.variation_san(reply['pv'][:10])))
    report = dict(sha256=hashes, reference=settings, start=start.fen(), scripted=start.ply(),
                  nodes=LIMIT, choice_review_nodes=1_000_000, games=data,
                  after_re1=board.fen(), reply_review_nodes=400_000, replies=refutations)
    output.with_suffix('.json').write_text(json.dumps(report, indent=2) + '\n')
    output.with_suffix('.pgn').write_text('\n\n'.join(records) + '\n')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs=3, type=Path, help='Prior, trial, reference')
    parser.add_argument('output', type=Path, help='Output stem for JSON and PGN')
    args = parser.parse_args()
    retry(args.paths, args.output)
