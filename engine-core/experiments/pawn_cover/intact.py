"""Replay the retained policy against both prior runs. Use only the gated subset as a prediction."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
import chess.engine
from reference import HERE, root, configure, result, digest, compare, STOCKFISH
from research import read, write
from sample import board, group
from match_nodes import game


def intact(b):
    k=b.king(b.turn)
    center=k+(8 if b.turn else -8)
    return (k in ((1,2,6) if b.turn else (57,58,62))
            and all(b.piece_at(s)==chess.Piece(chess.PAWN,b.turn)
                    for s in (center-1,center,center+1)))


def replay(path,epd):
    report=dict(sha256=read('target')['sha256']+[digest(path)])
    with chess.engine.SimpleEngine.popen_uci(str(path),timeout=180) as e:
        configure(e)
        def verify(b,step):
            v=result(e,b,step['nodes'])
            if v!=step['trial' if intact(b) else 'default']:
                raise ValueError('Unexpected search result',b.fen(),v)
            return v
        cases=read('target')['cases']
        for b,c in zip([root(),root().mirror()],cases,strict=True):
            for s in c['steps']:
                verify(b,s)
        print('target reproduced',flush=True)
        report['target_searches']=sum(len(c['steps']) for c in cases)
        for name,pool in [('independent','positions'),('observed','played')]:
            inputs=read(pool)
            changes=[]
            count=matched=0
            for r in read(name)['records']:
                b=board(inputs[r['index']])
                for s in r.get('steps',[r]):
                    v=verify(b,s)
                    count+=1
                    matched+=int(intact(b))
                    if v!=s['default']:
                        changes.append(dict(index=r['index'],nodes=s['nodes'],before=s['default']['san'],
                                            after=v['san'],changed=v['move']!=s['default']['move']))
            report[name]=dict(searches=count,intact=matched,changes=changes)
            print(name,count,len(changes),flush=True)
        matches=[]
        for s in read('wide')['records']:
            v=verify(board(s['source']),dict(s,nodes=10000))
            if v['move']!=s['default']['move']:
                matches.append(s['index'])
        report['changed_among_retained']=matches
        bk=read('benchmark')
        hits=0
        for line,r in zip(epd.read_text().strip().splitlines(),bk['records'],strict=True):
            b=chess.Board()
            info=b.set_epd(line)
            v=result(e,b,bk['nodes'])
            if info['id']!=r['id'] or v['move']!=r['searches'][0]['move']:
                raise ValueError('BK result changed')
            hits+=int(b.parse_uci(v['move'])==info['bm'][0])
        report['bk_hits']=hits
        print('retained',matches,'BK',hits,flush=True)
    write('intact',report)


def games(path,sf):
    if digest(sf)!=STOCKFISH:
        raise ValueError('Unexpected reference')
    tasks=[(i+1,'',chess.Board(),i,'intact',path,sf,None) for i in (0,1)]
    with ThreadPoolExecutor(2) as pool:
        results=list(pool.map(game,tasks))
    if results[0][2]!=results[1][2]:
        raise ValueError('Settings changed')
    write('intact_games',dict(sha256=[digest(path),STOCKFISH],nodes=89792,
                              settings=results[0][2],games=[r[0] for r in results]))
    (HERE/'intact_games.pgn').write_text('\n\n'.join(r[1] for r in results)+'\n')


if __name__=='__main__':
    mode=sys.argv[1]
    paths=[Path(p).resolve() for p in sys.argv[2:]]
    if mode=='replay':
        replay(*paths)
    elif mode=='games':
        games(*paths)
    elif mode=='puzzles':
        row=compare(paths,10000,selector=lambda b:intact(b) and group(b) is not None,subset='cover')
        if (row['other']['count']+row['cover']['count']!=1279 or row['other']['signatures_changed']
                or row['cover']['signatures_changed']):
            raise ValueError('Puzzle regression')
        write('intact_puzzles',row)
        print(row)
    else:
        raise ValueError('Unexpected action')
