"""Keep the two development archives separate. Audit transpositions and reflections."""
from pathlib import Path
import io, json, subprocess, hashlib
import chess, chess.pgn

HERE=Path(__file__).resolve().parent
E=HERE.parent.parent
PIN='ce4ad518b31d655e5179b7bc55e16f93160ecd29'
def side(name):
    return subprocess.check_output(['git','show',PIN+':engine-core/experiments/kingnet/'+name])
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
def require(ok):
    if not ok: raise ValueError('PGN or opening mismatch')
def read(raw):
    f=io.StringIO(raw.decode())
    while (g:=chess.pgn.read_game(f)) is not None:
        require(not g.errors and g.board()==chess.Board())
        yield g
def moves(g): return tuple(m.uci() for m in g.mainline_moves())
def key(line):
    b=chess.Board()
    for m in line:b.push_uci(m)
    other=b.mirror()
    return min(v.board_fen() for v in (b,b.transform(chess.flip_horizontal),other,other.transform(chess.flip_horizontal)))
def fingerprints(lines):
    require(all(len(m)==16 for m in lines))
    return [{key(m[:n]) for m in lines} for n in (8,16)]
def overlap(a,b):
    return {n:len(x&y) for n,x,y in zip((8,16),fingerprints(a),fingerprints(b),strict=True)}

def audit():
    local=set()
    complete=set()
    fresh=set()
    data=json.loads((HERE.parent/'all-external.json').read_text())
    paths={sha(f.read_bytes()):f for f in E.rglob('*.pgn')}
    for row in data['reports']:
        games=list(read(paths[row['pgn_sha256']].read_bytes()))
        require(len(games)==row['pairs']*2)
        for g in games:
            m=moves(g)
            complete.add(m)
            local.add(m[:16])
    require(len(complete)==776 and len(local)==388)
    rook={moves(g) for g in read((E/'rookhold/development.pgn').read_bytes())}
    require(len(rook)==64)
    books=set()
    names={}
    for n in ('development','followup','replication'):
        raw=side(n+'.pgn')
        lines=[moves(g) for g in read(raw)]
        books.update(lines)
        names[n]=dict(sha256=sha(raw),records=len(lines))
    evidence=json.loads(side('verified.json'))
    require(evidence['sha256']==json.loads((HERE.parent/'lock.json').read_text())['engines'][2])
    require(evidence['reference']==json.loads((HERE.parent/'verified.json').read_text())['reference'])
    normal=json.loads(side('standard.json'))
    log=side('start.jsonl')
    require(sha(log)==normal['log_sha256'])
    for s in log.splitlines():
        x=json.loads(s)
        require(x['hashes'][1]==evidence['sha256'] and x['reference']==evidence['reference'])
    results=[]
    side_games=set()
    for row in [*evidence['matches'],dict(pgn='start.pgn',pairs=1,requested_ms=2000,pgn_sha256=normal['pgn_sha256'])]:
        raw=side(row['pgn'])
        require(sha(raw)==row['pgn_sha256'])
        games=list(read(raw))
        opening=0 if row['pgn']=='start.pgn' else 16
        require(len(games)==2*row['pairs'])
        for i,g in enumerate(games):
            h=g.headers
            require(h['ReferenceSkill']=='20' and h['ReferenceThreads']=='1' and h['ReferenceLimitStrength']=='false' and h['Ponder']=='false')
            require(int(h['MoveTimeMs'])==row['requested_ms'] and int(h['OpeningPlies'])==opening)
            sfwhite=h['White'].startswith('Stockfish 19')
            require(h['White' if sfwhite else 'Black']=='Stockfish 19 ('+evidence['sha256'][:12]+')')
            require(h['Black' if sfwhite else 'White'].startswith('gma-engine-'))
            b=g.end().board()
            require(b.is_checkmate() and b.result()==h['Result']==('1-0' if sfwhite else '0-1'))
            m=moves(g)
            side_games.add(m)
            if i%2:
                prev=games[i-1]
                require(m[:opening]==moves(prev)[:opening] and prev.headers['White']==h['Black'] and prev.headers['Black']==h['White'])
            if opening:
                require(m[:opening] in books)
                fresh.add(m[:opening])
        results.append(dict(file=row['pgn'],games=len(games),pgn_sha256=sha(raw)))
    require(len(side_games)==50 and len(fresh)==24)
    return dict(other=PIN,books=names,kingnet_lines=len(books),rookhold_lines=len(rook),
                full_local_games=len(complete),kingnet_losses=results,duplicate_games=len(complete&side_games),
                both_books=overlap(rook,books),external_pairs=overlap(local,fresh),
                total_external_pairs=[len(local),len(fresh)],kingnet_start_games=2)

if __name__=='__main__':
    print(json.dumps(audit(),indent=2))
