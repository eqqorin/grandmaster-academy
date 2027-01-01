"""Choose the trial for untouched openings using only control games and puzzles."""
from start import here, json, require

def ranking():
    ids=json.loads((here/'builds.json').read_text())
    scores={}
    for name,offset in [('king',24),('reply',72)]:
        p=here/(name+'-parent.jsonl')
        h,*pairs,last=map(json.loads,p.read_text().splitlines())
        require(last['complete'] and len(pairs)==32 and h['nodes']==16000 and h['offset']==offset)
        require(h['engine_sha256']==[ids[name],ids['direct']])
        require([r['index'] for r in pairs]==list(range(offset,offset+32)))
        require(all(sorted(g['white'] for g in r['games'])==[0,1] for r in pairs))
        score=sum(g['score'] for r in pairs for g in r['games'])
        require(score==last['points'])
        bank=json.loads((here/(name+'-bank.json')).read_text())
        require(bank['binary']==ids[name] and bank['requested_nodes']==10000)
        scores[name]=(score,bank['correct'])
    # Equal scores on both criteria retain the first registered trial.
    return max(scores,key=scores.get),scores

if __name__=='__main__':
    choice,values=ranking()
    print(choice)
