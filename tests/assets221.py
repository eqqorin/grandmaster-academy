"""Check the entire checkout, including files outside the worker manifest."""
from pathlib import Path
import re

def audit():
    root = Path(__file__).resolve().parents[1]
    insecure = re.compile(rb'http:(?:\\?/){2}gmacademy[.]app(?=[^a-z0-9.-]|$)', re.I)
    hits = []
    for path in root.rglob('*'):
        if any(part in {'.git','node_modules','__pycache__'} for part in path.parts):
            continue
        if path.is_symlink() or not path.is_file():
            continue
        with path.open('rb') as source:
            tail = b''
            while block := source.read(65536):
                if insecure.search(tail + block):
                    hits.append(str(path.relative_to(root)))
                    break
                tail = block[-32:]
    assert not hits, f'Insecure Academy asset origins in {hits}'

if __name__ == '__main__':
    audit()
