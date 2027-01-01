"""Postgame diagnostic. Find legal opportunities and repeat at the observed node count."""
import json,sys
from pathlib import Path
import chess.pgn
import chess.engine
from inputs import HERE,load,require,digest
from delay import search,check,configure

TAGS=('raids-external','raids-parent')
LIMIT=2400000


def candidates(b):
    us=b.turn
    if b.is_check() or not b.pieces(chess.QUEEN,not us) or not b.pieces(chess.ROOK,not us):
        return []
    return sorted(b.san(m) for m in b.legal_moves
                  if b.piece_type_at(m.from_square)==chess.QUEEN
                  and b.piece_type_at(m.to_square)==chess.PAWN
                  and (m.to_square if us else m.to_square^56)>=40
                  and not b.gives_check(m))


def cases(tag):
    v=load(HERE/'matches.json')[tag]
    f=HERE/(tag+'.jsonl')
    require(digest(f)==v['log_sha256'] and digest(f.with_suffix('.pgn'))==v['pgn_sha256'])
    header,*pairs,end=[json.loads(s) for s in f.read_text().splitlines()]
    require(end['complete'] and len(pairs)==v['opening_pairs'])
    moves=0
    with f.with_suffix('.pgn').open() as source:
        for k,pair in enumerate(pairs):
            for j,g in enumerate(pair['games']):
                pgn=chess.pgn.read_game(source)
                require(pgn and not pgn.errors and int(pgn.headers['Round'])==pair['index']+1)
                require(pgn.headers['White' if g['white']==0 else 'Black'].endswith('('+v['hashes'][0][:12]+')'))
                b=pgn.board()
                seq=list(pgn.mainline_moves())
                require([m.uci() for m in seq[16:]]==g['moves'].split())
                for i,m in enumerate(seq):
                    ply=i-16
                    if ply>=0 and ply%2==g['white']:
                        moves+=1
                        targets=candidates(b)
                        if targets:
                            nodes,depth=g['search'][ply]
                            yield b.copy(),dict(game=2*k+j+1,rd=pair['index']+1,ply=i+1,fen=b.fen(),
                                                played=b.san(m),targets=targets,nodes=nodes,depth=depth)
                    b.push(m)
        require(chess.pgn.read_game(source) is None and moves==v['turns'][0])


def inputs():
    return dict(matches=digest(HERE/'matches.json'),schedule=digest(HERE/'screen.json'))


def run(old,new,sf):
    hashes=load(HERE/'screen.json')['engines']
    require([digest(path) for path in (old,new,sf)]==[hashes[3],hashes[1],hashes[2]])
    def open_engine(path):
        return chess.engine.SimpleEngine.popen_uci(str(path.resolve()),timeout=180)
    with open_engine(old) as parent,open_engine(new) as trial,open_engine(sf) as ref:
        configure(parent)
        configure(trial)
        require(configure(ref,True)==load(HERE/'verified.json')['reference'])
        records=[]
        scored=set()
        for b,item in cases(TAGS[0]):
            lines=[]
            forced=[]
            game=item['game']
            if item['nodes'] and item['depth']:
                lines=[search(engine,b,item['nodes']) for engine in (parent,trial)]
                prev,now=[line['choice'] for line in lines]
                if prev!=now and game not in scored and now==item['played'] and lines[1]['depth']==item['depth']:
                    forced=[search(ref,b,LIMIT,m) for m in (prev,now)]
                    scored.add(game)
            records.append(dict(item=item,lines=lines,forced=forced))
            print(game,item['ply'],len(forced),file=sys.stderr,flush=True)
    return dict(**inputs(),records=records,internal=[v for _,v in cases(TAGS[1])])


def summary(rows,tag):
    count=load(HERE/'matches.json')[tag]['turns'][0]
    return dict(turns=count,opportunities=len(rows),games=len({v['game'] for v in rows}),
                played=sum(v['played'] in v['targets'] for v in rows))


def divergence():
    tag=TAGS[1]
    log=HERE/(tag+'.jsonl')
    require(digest(log)==load(HERE/'matches.json')[tag]['log_sha256'])
    _,*pairs,end=[json.loads(s) for s in log.read_text().splitlines()]
    require(end['complete'] and len(pairs)==20)
    forks=[]
    for p in pairs:
        a,b=p['games']
        require(a['white']!=b['white'])
        x,y=a['moves'].split(),b['moves'].split()
        if x==y:
            require(a['termination']==b['termination'] and a['score']+b['score']==1)
            continue
        board=chess.Board()
        for m in p['opening'].split():
            board.push_uci(m)
        require(board.ply()==16)
        for i,(u,v) in enumerate(zip(x,y)):
            if u!=v:
                trial,control=(u,v) if i%2==a['white'] else (v,u)
                options=candidates(board)
                forks.append(dict(rd=p['index']+1,ply=board.ply()+1,fen=board.fen(),
                                  targets=options,trial=board.san(board.parse_uci(trial)),
                                  parent=board.san(board.parse_uci(control)),
                                  points=a['score']+b['score']))
                break
            board.push_uci(u)
        else:
            raise ValueError('One game ended early with identical moves')
    return dict(same=len(pairs)-len(forks),diverged=len(forks),details=forks)


def audit(evidence):
    require(all(evidence[k]==v for k,v in inputs().items()))
    require(evidence['internal']==[v for _,v in cases(TAGS[1])])
    seen=set()
    mismatches=[]
    changes=[]
    forced=[]
    zeros=[]
    for (b,item),r in zip(cases(TAGS[0]),evidence['records'],strict=True):
        require(item==r['item'])
        game=item['game']
        if not item['nodes'] or not item['depth']:
            require(not r['lines'] and not r['forced'])
            zeros.append([game,item['ply']])
            continue
        for line in r['lines']:
            check(b,line,item['nodes'])
            require(line['used']<=item['nodes'])
        old,new=[line['choice'] for line in r['lines']]
        if new!=item['played'] or r['lines'][1]['depth']!=item['depth']:
            mismatches.append([game,item['ply']])
        elif old!=new:
            case=dict(game=game,ply=item['ply'],prior=old,trial=new)
            changes.append(case)
            if game not in seen:
                seen.add(game)
                for m,line in zip([old,new],r['forced'],strict=True):
                    check(b,line,LIMIT)
                    require(m==line['choice'])
                scores=[x['score'] for x in r['forced']]
                forced.append(dict(**case,scores=scores,
                                   change=scores[1]-scores[0] if max(map(abs,scores))<4000 else None))
                continue
        require(not r['forced'])
    return dict(external=summary([v['item'] for v in evidence['records']],TAGS[0]),
                internal=summary(evidence['internal'],TAGS[1]),zero=zeros,mismatches=mismatches,
                differences=changes,comparisons=forced,paired=divergence())


if __name__=='__main__':
    if sys.argv[1]=='--audit':
        print(json.dumps(audit(load(HERE/'opportunities.json')),indent=2))
    else:
        records=run(*map(Path,sys.argv[1:]))
        audit(records)
        print(json.dumps(records,separators=(',',':')))
