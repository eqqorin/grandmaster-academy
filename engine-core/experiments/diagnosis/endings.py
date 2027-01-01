"""Check all Crownforge turns at four or fewer pieces with available exact WDL."""
from trace import tasks, here, require, chess, sys, json
import chess.syzygy

def inspect(table, games):
    records=[]
    for tag,index,ms,opening,g in games:
        b=chess.Board()
        for token in opening.split():
            b.push_uci(token)
        for token in g['moves'].split():
            if b.turn==(g['white']==0) and chess.popcount(b.occupied)<=4:
                wdl=table.get_wdl(b)
                record=dict(tag=tag,round=index,ply=b.ply()+1,fen=b.fen(),wdl=wdl,played=token)
                records.append(record)
            b.push_uci(token)
    return records

if __name__=='__main__':
    with chess.syzygy.open_tablebase(sys.argv[1]) as table:
        before=inspect(table,tasks(here.parent/'exchanges',['direct-external','direct-longer']))
        now=inspect(table,tasks(here,['start']+[f'clock-{i}-{ms}' for i in range(4) for ms in (150,1000)]))
        print(json.dumps(dict(prior=before,additional=now),indent=2))
