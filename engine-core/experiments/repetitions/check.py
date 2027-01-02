"""Check the stored evidence without running either engine."""
from paired import BOOK, HERE, PLAN, ROOT, SCHEDULE, digest, json, load


def require(condition):
    if not condition:
        raise ValueError('Inconsistent evidence')


def verify_all():
    screen = load(HERE/'screen.json')
    default, trial, ref = screen['engines']
    require(digest(HERE/'MATCH.md') == PLAN and len({default, trial, ref}) == 3)
    analysis = load(HERE/'analysis.json')
    require(analysis['puzzles'] == digest(ROOT.parents[1]/'assets/problems.json'))
    require([[m['score'] for m in pair] for pair in analysis['cycle']] ==
            [['cp0', 'mate-1'], ['cp0', 'cp0']])
    require([t['nodes'] for t in analysis['ordinary']] == [10000, 20000])
    require([t['nodes'] for t in analysis['history']] == [30000, 120000])
    choices = load(HERE/'choices.json')
    require(choices['reference'] == ref and choices['cases'] == analysis['cases'])
    forced = {c['index']:c['options'] for c in choices['results']}
    visited = set()
    shifts = {}
    for run in analysis['history']:
        differences = []
        used = set()
        for i, a, b in run['changed']:
            require(i not in used and 0 <= i < 67 and a != b)
            used.add(i)
            for m in (a, b):
                require(forced[i][m]['requested'] == 600000)
                visited.add((i, m))
            differences.append(forced[i][b]['score'] - forced[i][a]['score'])
        require(run['repeats'] == [67, 67-len(used)])
        shifts[run['nodes']] = dict(higher=sum(d > 0 for d in differences),
                                   same=differences.count(0), lower=sum(d < 0 for d in differences))
    require(visited == {(i, m) for i in forced for m in forced[i]})
    flips = {}
    for run in analysis['ordinary']:
        offered = run['changed']
        gains = sum(ans == new != old for _, ans, old, new in offered)
        losses = sum(ans == old != new for _, ans, old, new in offered)
        require(len(offered) == gains + losses and
                run['correct'][1] - run['correct'][0] == gains - losses)
        flips[run['nodes']] = [gains, losses]
    matches = load(HERE/'matches.json')
    audit = load(HERE/'replay.json')
    summary = load(HERE/'series.json')
    prior = load(ROOT/'incursion/summary.json')
    proof = load(HERE/'verified.json')
    require(summary['current'] == digest(HERE/'matches.json') and
            summary['prior'] == digest(ROOT/'incursion/summary.json') and summary['plan'] == PLAN)
    require(proof['sha256'] == ref and proof['games'] == 16 and
            proof['reference'] == summary['reference'] == prior['reference'])
    for metric in ('games', 'wins', 'draws', 'losses'):
        require(prior['archive'][metric] + proof[metric] == summary['archive'][metric] ==
                sum(x[metric] for x in summary['builds'].values()))
    for name, start, count, nodes, ms in SCHEDULE:
        m = matches[name]
        a = audit[name]
        require(m['complete'] and m['book'] == digest(BOOK) and
                m['offset'] == start and m['opening_pairs'] == count)
        require(m['hashes'] == [trial, ref if ms else default] and
                m['nodes_per_move'] == nodes and m['requested_ms'] == ms)
        require(a['pgn'] == m['pgn_sha256'] == digest(HERE/(name+'.pgn')) and
                m['log_sha256'] == digest(HERE/(name+'.jsonl')) and a['games'] == count*2)
        require(a['totals'] == [m['losses'], m['draws'], m['wins']])
    tactics = load(HERE/'tactics.json')
    require(tactics['source'] == matches['visit-external']['pgn_sha256'] and
            tactics['turns'] == matches['visit-external']['turns'][0])
    steps = [s for g in tactics['records'] for s in g['turns']]
    zero = load(HERE/'interruption.json')
    require(zero['source'] == tactics['source'] and zero['engines'] == [trial, ref])
    require([row['event'] for row in zero['checks']] ==
            matches['visit-external']['candidate_depth_zero'])
    bishops = load(HERE/'bishops.json')
    from hashlib import sha256
    raw = (HERE/'visit-external.jsonl').read_bytes().splitlines(keepends=True)[2]
    require(bishops['pair'] == sha256(raw).hexdigest())
    pair = json.loads(raw)
    white, = [g for g in pair['games'] if g['white'] == 0]
    require(pair['index'] == 73 and white['termination'] == 'FIFTY_MOVES' and white['score'] == 0.5)
    sample = bishops['samples']
    require(bishops['builds'] == screen['engines'] and
            [s['move'] for s in sample] == list(range(9, 107)))
    require(bishops['final'].endswith(' w - - 100 107'))
    require([s['budget'] for s in sample] == [n for n, d in white['search'][::2]])
    import chess
    b = chess.Board()
    for m in pair['opening'].split():
        b.push_uci(m)
    for i, m in enumerate(white['moves'].split()):
        if i % 2 == 0:
            require(sample[i//2]['played'] == b.san(b.parse_uci(m)))
        b.push_uci(m)
    require(b.is_fifty_moves() and b.fen() == bishops['final'])
    follow = load(HERE/'followup.json')
    require(follow['source'] == tactics['source'] and follow['builds'] == screen['engines'])
    require([(x['round'], x['ply']) for x in follow['checks']] == [
        (74, 35), (74, 51), (74, 52), (74, 57), (78, 80), (79, 73)])
    for x in follow['checks']:
        board = chess.Board(x['fen'])
        if x['round'] != 74:
            require(set(x['forced']) == {board.san(m) for m in board.legal_moves})
        for move, reply in x['forced'].items():
            require(reply['choice'] == move and board.is_legal(board.parse_san(move)))
    return dict(history=shifts, reviewed=len(forced), forced=len(visited), flips=flips,
                round74=dict(control_matches=sum(r['control'] == r['played'] for r in sample),
                             trial_matches=sum(r['trial'] == r['played'] for r in sample),
                             high=max(r['score'] for r in sample),
                             low=min(r['score'] for r in sample)),
                turns=tactics['turns'], missed=sum(bool(s['win']) for s in steps),
                avoidable=sum(bool(s['safe']) for s in steps),
                survival=sum(bool(s['tracked']) for g in tactics['records'] for s in g['escapes']),
                archive=summary['archive'], plies=sum(r['plies'] for r in audit.values()))


if __name__ == '__main__':
    print(json.dumps(verify_all(), indent=2))
