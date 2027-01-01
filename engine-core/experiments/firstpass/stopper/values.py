from census import DATA,HERE,load,require
import chess,json,subprocess
base=load(DATA/'deep.json')[0]
b=chess.Board(base['case']['fen'])
require(base['case']['rd']==14)
labels=['phase','base','threat_adjusted','material','pst','pawns','shield','storm','mobility','other','ring','pressure']
choices=[s['choice'] for s in base['forced']]
boards={}
for m in choices:
    p=b.copy()
    p.push_san(m)
    boards[m]=p.fen()
    for reply in ('Ng3','h5','Nxe4'):
        q=p.copy()
        try:
            q.push_san(reply)
        except ValueError:
            continue
        boards[m+' '+reply]=q.fen()
lines=subprocess.check_output([HERE/'terms'],input=''.join(fen+'\n' for fen in boards.values()),text=True).splitlines()
answer={}
for key,values in zip(boards,lines,strict=True):
    row=dict(zip(labels,map(int,values.split()),strict=True))
    for k in labels[3:]:
        row[k]=row[k]/24
    answer[key]=row
print(json.dumps(answer,indent=2))
