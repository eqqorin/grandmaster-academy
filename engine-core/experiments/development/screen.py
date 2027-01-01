"""Opening and puzzle comparisons with the played history supplied to both builds."""
from pathlib import Path
import sys
import json
from review import HERE, STOCKFISH, cases, configure, digest, analyze
from gauntlet import suite
import chess
import chess.engine
from contextlib import ExitStack
sys.path.insert(0, str(HERE.parent / 'minor_endings'))
from audit import compare, signature


def applies(b):
    return bool(b.castling_rights and b.occupied.bit_count() >= 24 and
                all(b.pieces(chess.QUEEN, c) and len(b.pieces(chess.ROOK, c)) == 2
                    for c in (chess.WHITE, chess.BLACK)) and
                any((b.bishops | b.knights) & b.occupied_co[c] & home
                    for c,home in [(chess.WHITE, chess.BB_RANK_1), (chess.BLACK, chess.BB_RANK_8)]))


def positions():
    for index,b in suite(0,40,HERE.parent/'forks/development.pgn'):
        if index % 2:
            b.pop()
        yield index,b


def choice(engine, b, n):
    m, score, nodes, depth, pv = signature(engine, b, n)
    return dict(move=m.uci(), san=b.san(m), score=str(score.relative), nodes=nodes, depth=depth)


def analyze_positions(paths, sf, group):
    if digest(sf) != STOCKFISH:
        raise ValueError('Expected native Stockfish 19')
    games = json.loads((HERE.parent / 'queen_forks/normal.json').read_text())
    with ExitStack() as stack:
        engines = [stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()), timeout=120))
                   for p in [*paths,sf]]
        settings = configure(engines[-1], True)
        records = []
        if group == 'original':
            boards = [(i,b) for i,b,_ in cases() if b.ply() in {16,22,7,9}]
        else:
            boards = list(positions())
        for index,b in boards:
            row = dict(index=index, fen=b.fen(), plies=b.ply(), active=applies(b),
                       history=' '.join(m.uci() for m in b.move_stack))
            original = group == 'original'
            budget = games['games'][index-1]['search'][b.ply()][0] if original else 20000
            row['budget'] = budget
            row['prior'], row['trial'] = [choice(e,b,budget) for e in engines[:2]]
            if original:
                if row['prior']['move'] != games['games'][index-1]['moves'].split()[b.ply()]:
                    raise ValueError('Failed to reproduce original decision')
                row['retries'] = {str(n): [choice(e,b,n)['san'] for e in engines[:2]]
                                  for n in [20000,50000,100000,200000]}
            if row['prior']['move'] != row['trial']['move']:
                for name in ('prior','trial'):
                    pick = row[name]
                    value,pv = analyze(engines[-1],b,1_000_000 if original else 300_000,b.parse_uci(pick['move']))
                    pick.update(reference_cp=value, line=b.variation_san(pv[:10]))
                row['delta'] = row['trial']['reference_cp'] - row['prior']['reference_cp']
                print(index,b.ply(),row['prior']['san'],row['trial']['san'],row['delta'],file=sys.stderr,flush=True)
            records.append(row)
    return dict(sha256=list(map(digest, [*paths,sf])), reference=settings, records=records)


if __name__ == '__main__':
    group = sys.argv[1]
    paths = list(map(Path,sys.argv[2:4]))
    if group in ('original','openings'):
        result = analyze_positions(paths, Path(sys.argv[4]), group)
    else:
        result = compare(paths, int(group), selector=applies, subset='opening')
        if result['other']['signatures_changed']:
            raise ValueError('Changes outside the opening condition')
    print(json.dumps(result, indent=2))
