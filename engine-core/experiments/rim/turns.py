"""Replay recorded turn budgets. Do not infer a particular search path from a root."""
from pathlib import Path
from statistics import median
import sys,json
import chess.pgn
from hashlib import sha256

HERE=Path(__file__).resolve().parent


def require(test):
    if not test:raise ValueError('Unexpected match record')


def read(p):return json.loads(p.read_text())


def scan(name):
    record=read(HERE/'matches.json')[name]
    pgn=HERE/(name+'.pgn')
    log=HERE/(name+'.jsonl')
    require(sha256(pgn.read_bytes()).hexdigest()==record['pgn_sha256'])
    require(sha256(log.read_bytes()).hexdigest()==record['log_sha256'])
    config,*pairs,done=map(json.loads,log.read_text().splitlines())
    require(done['complete'] and len(pairs)==record['opening_pairs'])
    require(config['engine_sha256']==record['hashes'])
    groups=[[[],[]] for _ in range(3)]
    failed=[]
    sparse=[]
    wins=[]
    with pgn.open() as f:
        for pair in pairs:
            for row in pair['games']:
                game=chess.pgn.read_game(f)
                require(game and not game.errors)
                identity=[pair['index'],'black' if row['white'] else 'white']
                board=game.board()
                moves=list(game.mainline_moves())
                require([m.uci() for m in moves[:16]]==pair['opening'].split())
                require([m.uci() for m in moves[16:]]==row['moves'].split())
                require(len(row['search'])==len(moves)-16)
                seen=False
                incomplete=False
                for i,move in enumerate(moves):
                    if i>=16:
                        j=i-16
                        side=row['white']^(j%2)
                        n,depth=row['search'][j]
                        data=n,depth,row['elapsed_ms'][side][j//2]
                        groups[0][side].append(data)
                        if j<30:groups[1][side].append(data)
                        if len(board.piece_map())<=12:
                            seen=True
                            groups[2][side].append(data)
                        if not (depth and n):
                            failed.append([*identity,i+1,*data])
                            incomplete=True
                    board.push(move)
                if seen:sparse.append(identity)
                if row['score']==1 and record['reference']:
                    require(board.is_checkmate() and board.turn==bool(row['white']))
                    wins.append(dict(identity=identity,plies=len(moves),fen=board.fen(),incomplete=incomplete))
        require(chess.pgn.read_game(f) is None)
    require([len(r) for r in groups[0]]==record['turns'])
    def summary(rows):
        if not rows:return dict(moves=0)
        return dict(moves=len(rows),median_nodes=median(d[0] for d in rows),
                    median_depth=median(d[1] for d in rows),median_ms=median(d[2] for d in rows))
    return dict(samples={key:list(map(summary,group)) for key,group in
                        zip(['all','first_fifteen_each','twelve_or_fewer'],groups,strict=True)},
                sparse_games=sparse,incomplete=failed,external_wins=wins)


if __name__=='__main__':
    print(json.dumps({k:scan(k) for k in ('rim-external','rim-parent')},indent=2))
