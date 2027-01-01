"""Re-search the archived decisions with their original history."""
from pathlib import Path
import json,sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'initiativeplay'))
import race as prior
ids=json.loads((here/'builds.json').read_text())
name=sys.argv[1]
prior.ids[name]=ids[name]
print(json.dumps(prior.run(name,Path(sys.argv[2])),indent=2))
