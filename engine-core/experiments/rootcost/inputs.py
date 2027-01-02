"""Shared file primitives for the root effort study."""
import json
from pathlib import Path
from hashlib import sha256
HERE=Path(__file__).resolve().parent


def load(f):
    return json.loads(f.read_text())


def require(ok):
    if not ok:
        raise ValueError('Invalid root effort evidence')


def digest(f):
    return sha256(f.read_bytes()).hexdigest()
