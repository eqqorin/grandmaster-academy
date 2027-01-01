"""Add the pin evaluation only to a clean scratch copy of firstpass."""
import hashlib
from pathlib import Path
import shutil
import sys
src,dst=map(Path,sys.argv[1:])
if hashlib.sha256((src/'src/search.rs').read_bytes()).hexdigest()!='1cecd66e13a0c5452493dc337d2201a7f742d4bcf1ccff37e981488b00801aaa':
    raise ValueError('Expected firstpass')
shutil.copytree(src,dst,ignore=shutil.ignore_patterns('target','wasmcheck','parity.txt'))
shutil.copyfile(Path(__file__).with_suffix('.rs'),dst/'src/eval/pins.rs')
p=dst/'src/eval.rs'
s=p.read_text()
old='return (base + threats.score(b)).clamp(-28000, 28000);'
if s.count(old)!=1: raise ValueError('Missing baseline')
s=s.replace('pub const MAX_PHASE:', 'mod pins;\n\npub const MAX_PHASE:').replace(old,'return (base + threats.score(b) + pins::adjust(b,entry.info.attacks)).clamp(-28000, 28000);')
p.write_text(s)
