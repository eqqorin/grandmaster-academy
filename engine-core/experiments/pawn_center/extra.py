"""Reserve further disjoint positions for the follow-up after the Caro-Kann miss."""
import json
import chess
import chess.pgn
from positions import HERE, CORE, key, applies


def additional():
    rows = []
    used = json.loads((HERE/'positions.json').read_text())
    seen = {key(r['fen']) for r in used}
    seen.update(key(r['fen']) for r in json.loads((HERE/'baseline.json').read_text())['records'])
    seen.update(key(r['fen']) for r in json.loads((HERE/'trap.json').read_text())['rows'])
    prior = {(r['source'],r['game']) for r in used}
    for path in [CORE/'experiments/forks/development.pgn',CORE/'book/balanced8.pgn',
                 *sorted(HERE.parent.glob('*/*external.pgn'))]:
        source = str(path.relative_to(CORE))
        with path.open() as stream:
            number = 0
            while g := chess.pgn.read_game(stream):
                number+=1
                if (source,number) in prior or g.errors or g.board().fen()!=chess.STARTING_FEN:
                    continue
                b = g.board()
                for m in g.mainline_moves():
                    b.push(m)
                    if b.ply()>18:
                        break
                    if b.ply()<5 or b.turn!=(len(rows)%2==1):
                        continue
                    if key(b.fen()) in seen or not applies(b) or b.is_check() or b.is_game_over():
                        continue
                    seen.add(key(b.fen()))
                    rows.append(dict(source=source,game=number,fen=b.fen(),
                                     moves=' '.join(m.uci() for m in b.move_stack)))
                    if len(rows)==64:
                        return rows
                    break
    return rows


if __name__=='__main__':
    rows=additional()
    print(len(rows))
    (HERE/'extra.json').write_text(json.dumps(rows,indent=2)+'\n')
