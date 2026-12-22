"""Independent second pass. Requires python-chess's chess package 1.11.2."""
import json, pathlib, chess, concurrent.futures
BASE=pathlib.Path('assets/masters142')
def verify(path):
    count=0
    for row,(line,*_) in enumerate(json.loads(path.read_text())):
        board=chess.Board()
        for token in line.split():
            try:
                move=board.parse_san(token)
                assert move and move in board.legal_moves
                board.push(move)
            except Exception as exc:
                raise RuntimeError((path.name,row,token,board.fen())) from exc
            count+=1
    return count
if __name__=='__main__':
    index=json.loads((BASE/'index.json').read_text())
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as pool:
        numbers=list(pool.map(verify, sorted(BASE.glob('games-*.json'))))
    assert len(numbers)==102 and sum(numbers)==index['totalMoves']
    print('Independent legal replay of all 102,000 games passed.',sum(numbers),'plies')
