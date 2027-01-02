"""Rerun the three diagnostic decisions with the combined build and both controls."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "center"))
from critical import probe

if __name__ == "__main__":
    rows = probe([Path(path) for path in sys.argv[1:]])
    for row in rows:
        row['name'] = {'quick': 'quick', 'mono': 'correct', 'centralrisk': 'coord'}[row['name']]
    print(json.dumps(rows, indent=2))
