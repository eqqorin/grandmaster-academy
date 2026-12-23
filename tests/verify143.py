"""Verify every published game/position pair independently with chess 1.11.2."""
import chess, json, pathlib, struct, multiprocessing
base = pathlib.Path('assets/masters142')
out = pathlib.Path('assets/positions143')
items = set()
mask = 0xffffffff
def key(fen):
    a,b=0x811c9dc5,0x1f123bb5
    for c in fen.encode():
        a=((a^c)*16777619)&mask
        b=(((b^(b>>15))+c)*0x45d9f3b)&mask
    return (b<<32)|a
def verify(i):
    n=0
    for row,(line,*_) in enumerate(json.loads((base/f'games-{i}.json').read_text())):
        game_id=i*1000+row
        board=chess.Board()
        seen=set()
        for token in line.split()+[None]:
            s=board.epd(en_passant='legal')
            move=board.parse_san(token) if token else None
            if s not in seen:
                seen.add(s)
                code=0
                if move:
                    code=move.from_square | (move.to_square<<6) | (((move.promotion or 1)-1)<<12)
                value=key(s)|(game_id<<64)|(code<<81)
                if value not in items:
                    raise ValueError((game_id,token,s))
                n+=1
            if move: board.push(move)
    return n
if __name__=='__main__':
    manifest=json.loads((out/'manifest.json').read_text())
    for i,size in enumerate(manifest['sizes']):
        buf=(out/f'{i}.bin').read_bytes()
        assert len(buf)==size and size%12==0
        for a,b,c in struct.iter_unpack('<III',buf):
            assert ((a^b)&127)==i
            items.add(a|(b<<32)|(c<<64))
    assert len(items)==manifest['positions']==sum(manifest['sizes'])//12
    print('Checking',len(items),'records',flush=True)
    with multiprocessing.get_context('fork').Pool(4) as pool:
        counts=[]
        for i,n in enumerate(pool.imap_unordered(verify,range(102))):
            counts.append(n)
            if (i+1)%10==0: print(i+1,'batches verified',flush=True)
    assert len(counts)==102 and sum(counts)==len(items)
    print('All',sum(counts),'distinct game positions and first continuations verified.')
