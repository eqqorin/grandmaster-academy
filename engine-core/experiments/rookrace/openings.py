"""Generate a new book for later work, disjoint from the current and older books."""
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'escapes'))
import future


def configure():
    future.require(future.digest(Path(future.__file__)) ==
                   'ce3b9f6d30c6db80bfd0a4e389403a8ab342314e1abbba927e0c72b812307ae7')
    previous = future.HERE / 'development.pgn'
    future.require(future.digest(previous) == 'dd131edfac9d79a7c4aec7d96d3d69151eeee32515cdd825a81b5c9e87668c76')
    if previous not in future.PRIOR:
        future.PRIOR.append(previous)
    future.SEED = 1203477


if __name__ == '__main__':
    configure()
    directory = Path(sys.argv[1])
    if sys.argv[2] == '--audit':
        print(json.dumps(future.audit(directory), indent=2))
    else:
        future.make(directory, Path(sys.argv[2]))
        future.audit(directory)
