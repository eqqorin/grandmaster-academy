from pathlib import Path
import hashlib,json,subprocess,chess,chess.pgn,sys,io
ref,d=map(Path,sys.argv[1:3])
pin='ab006985da1b4f11c78f64dabd03f371519ea1d8'
base='engine-core/experiments/breakthrough/'
def raw(n):return subprocess.check_output(['git','show',pin+':'+base+n])
def sha(b):return hashlib.sha256(b).hexdigest()
def games(b):
    f=io.StringIO(b.decode())
    while g:=chess.pgn.read_game(f):
        assert not g.errors
        yield g
pgn=raw('finish-reserve-1.pgn')
log=raw('finish-reserve-1.jsonl')
proof=json.loads(raw('finish-reserve-1.json'))['finish-reserve-1']
head,r1,r2,tail=map(json.loads,log.splitlines())
assert sha(pgn)==proof['pgn_sha256'] and sha(log)==proof['log_sha256']
assert head['engine_sha256']==proof['hashes'] and head['engine_sha256'][1]==sha(ref.read_bytes())
assert proof['reference']==json.loads((d/'verified.json').read_text())['reference']
assert head['full_reference'] and head['ms']==proof['requested_ms']==1000 and head['pairs']==2
for row in (r1,r2):assert len(row['games'])==2 and sorted(t['white'] for t in row['games'])==[0,1]
assert tail['complete'] and [tail[k] for k in ['wins','draws','losses']]==[0,1,3]
out=[]
for game,(row,info) in zip(games(pgn),[(row,t) for row in (r1,r2) for t in row['games']],strict=True):
    side=info['white']
    assert proof['hashes'][side][:12] in game.headers['White'] and proof['hashes'][1-side][:12] in game.headers['Black']
    assert int(game.headers['Round'])==row['index']+1 and game.headers['MoveTimeMs']=='1000' and game.headers['ReferenceSkill']=='20' and game.headers['ReferenceLimitStrength']=='false'
    assert len(info['search'])==len(info['moves'].split()) and all(min(pair)>0 for pair in info['search'])
    b=game.board()
    critical=[]
    for i,(token,m) in enumerate(zip(row['opening'].split()+info['moves'].split(),game.mainline_moves(),strict=True)):
        assert m.uci()==token and m in b.legal_moves and not b.is_game_over()
        san=b.san(m)
        b.push(m)
        if i in (76,80,84) and side==1 and row['index']==74:critical.append((b.epd(),san))
    if side==1 and row['index']==74:
        assert len(set(critical))==1 and critical[0][1]=='Qf7+' and b.is_repetition(3) and b.ply()==85 and game.headers['Result']=='1/2-1/2' and info['score']==0.5
    else:assert b.is_checkmate() and game.headers['Result']==('1-0' if side==1 else '0-1') and info['score']==0
    out.append(dict(white=side,plies=b.ply(),score=info['score'],end=info['termination'],clock=b.halfmove_clock,decisions=critical))
def keys(payload):
    seen={8:set(),16:set()}
    for g in games(payload):
        b=g.board()
        for i,m in enumerate(g.mainline_moves(),1):
            b.push(m)
            if i in seen:
                for pos in (b,b.mirror()):seen[i].update([pos.board_fen(),pos.transform(chess.flip_horizontal).board_fen()])
            if i==16:break
    return seen
a=keys(raw('development.pgn'))
b=keys((d/'development.pgn').read_bytes())
print(json.dumps(dict(pin=pin,pgn=sha(pgn),log=sha(log),stockfish=sha(ref.read_bytes()),pair=out,overlap={k:len(a[k]&b[k]) for k in a}),indent=2))
