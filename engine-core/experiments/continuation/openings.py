"""Check the next offline development book against every prior suite."""
from pathlib import Path
import sys
import chess.pgn
from diagnostic import ROOT, digest
from gauntlet import BOOK, suite
from research_openings import exclude


def audit(path, reference):
    prior = [BOOK, *(ROOT.parent/d/'development.pgn' for d in ('expansion', 'forks', 'threats', 'quiescence'))]
    new = exclude([path])
    if len(new) != 512 or new & exclude(prior):
        raise ValueError('Repeated position at plies eight or sixteen')
    games = suite(0, 256, path)
    previous = 0
    reference_hash = digest(reference)
    with path.open() as src:
        for i, b in games:
            game = chess.pgn.read_game(src)
            if (game.errors or game.end().board().fen() != b.fen() or game.headers['Seed'] != '864197'
                    or game.headers['TeacherSHA256'] != reference_hash
                    or int(game.headers['Round']) != i+1 or int(game.headers['Attempt']) <= previous):
                raise ValueError('Unexpected opening details')
            previous = int(game.headers['Attempt'])
        if chess.pgn.read_game(src) is not None:
            raise ValueError('Unexpected extra opening')
    print(len(games), 'accepted in', previous, 'attempts', digest(path))


if __name__ == '__main__':
    audit(*map(Path, sys.argv[1:]))
