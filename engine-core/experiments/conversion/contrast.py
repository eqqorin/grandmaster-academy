"""Reference scores on differences in the rook draw and one timed fallback."""
from pathlib import Path
from contextlib import ExitStack
import sys,json
import chess.pgn,chess.engine
from verify import here,require,hashes,digest
from review import analyze,configure


def read(name):
    return json.loads((here/(name+'.json')).read_text())


def force(sf,b,m):
    return analyze(sf,b,400000,b.parse_uci(m))


def review(sf,combo):
    trace=read('revised-draw')
    changes={d['ply']:d for d in trace['decisions'] if d['ply'] in trace['changed']}
    require(len(changes)==17)
    with (here/'revised-external.pgn').open() as stream:
        games=[chess.pgn.read_game(stream) for _ in range(8)]
    game,=[g for g in games if g.headers['Round']=='191' and g.headers['Result']=='1/2-1/2']
    b=game.board()
    scored=[]
    for m in game.mainline_moves():
        ply=b.ply()+1
        if ply in changes:
            r=changes[ply]
            require(b.turn==chess.BLACK and m.uci()==r['revised']['move'])
            a,c=[force(sf,b,r[k]['move']) for k in ['revised','release']]
            scored.append(dict(ply=ply,revised=a,release=c,delta=a['score']-c['score']))
        b.push(m)
    require(len(scored)==17 and b.fen()==trace['fen'])
    with (here/'combined-external.jsonl').open() as f:
        pair=list(map(json.loads,f.read().splitlines()))[-2]
    g,=[g for g in pair['games'] if g['white']==0]
    require(pair['index']==55 and g['search'][22]==[0,0] and g['score']==0)
    b=chess.Board()
    moves=(pair['opening']+' '+g['moves']).split()
    for move in moves[:38]:
        b.push_uci(move)
    require(moves[38]=='a2a1' and b.turn==chess.WHITE)
    n=int(read('combined-external')['combined-external']['median_nodes'][0])
    retry=analyze(combo,b,n)
    a=force(sf,b,moves[38])
    c=force(sf,b,retry['move'])
    return dict(differences=scored,
                fallback=dict(fen=b.fen(),elapsed_ms=g['elapsed_ms'][0][11],
                              actual=a,retry=retry,reference_retry=c,delta=c['score']-a['score']))


if __name__=='__main__':
    ids=read('deeper-builds')
    with ExitStack() as stack:
        paths=list(map(Path,sys.argv[1:]))
        require(list(map(digest,paths))==[hashes['reference'],ids['combined']])
        sf,combo=[stack.enter_context(chess.engine.SimpleEngine.popen_uci(str(p.resolve()),timeout=120)) for p in paths]
        require(configure(sf,True)==read('deeper-verified')['reference'])
        print(json.dumps(review(sf,combo),indent=2))
