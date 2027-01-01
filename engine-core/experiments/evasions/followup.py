"""Recheck the two follow-up games on a previously seen opening."""
import sys
from pathlib import Path
from verify import here, check, record, verify, hashes, digest, require, book

if __name__=='__main__':
    reference=Path(sys.argv[1])
    require(digest(reference)==hashes['reference'])
    result=check('evasions-retest',209,1,None)
    manifest=here/'followup.json'
    record(manifest,{'evasions-retest':result})
    evidence=verify(reference,[manifest],[book])
    require(evidence['games']==2)
    record(here/'followup-proof.json',evidence)
    print(evidence)
