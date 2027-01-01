"""Run the same independent correction audit on the arithmetic-only implementation."""
from pathlib import Path
p=Path(__file__).resolve().parent/'verify.py'
source=p.read_text()
assert source.count("probe=d/'probe'")==1 and source.count("d/'compact")==3
exec(compile(source.replace("probe=d/'probe'","probe=d/'fused-probe'").replace("d/'compact", "d/'fused"),str(p),'exec'))
