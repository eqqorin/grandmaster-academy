"""Apply a private static score cache to a disposable firstpass copy."""
from pathlib import Path
import hashlib,shutil,sys

HERE=Path(__file__).resolve().parent
OLD=HERE.parents[1]/'firstpass/trial'
TRIAL=HERE/'trial'
FILE=TRIAL/'src/search.rs'
BASE='cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5'



def require(ok):
    if not ok:
        raise ValueError('Invalid scratch trial')


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def setup():
    require(digest(OLD/'target/release/uci')==BASE)
    require(digest(OLD/'src/search.rs')=='1cecd66e13a0c5452493dc337d2201a7f742d4bcf1ccff37e981488b00801aaa')
    require(digest(OLD/'src/eval.rs')=='71605171c9cd7d749ff1e8a341e6e3f9eea541660f714ebdfbd281d5cc3a391b')
    TRIAL.mkdir()
    for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
        shutil.copyfile(OLD/f,TRIAL/f)
    for d in ('src','tests','net','book','weights'):
        shutil.copytree(OLD/d,TRIAL/d)
    code=FILE.read_text()
    for before,after in [
        ('mod lifts;', 'mod lifts;\nmod memo;'),
        ('    evaluator: Evaluator,','    evaluator: Evaluator,\n    scores: memo::Scores,'),
        ('            evaluator: Evaluator::default(),','            evaluator: Evaluator::default(),\n            scores: memo::Scores::default(),')
    ]:
        require(code.count(before)==1)
        code=code.replace(before,after)
    FILE.write_text(code)
    (TRIAL/'src/search/memo.rs').write_text((HERE/'memo.rs').read_text()+'\n'+(HERE/'cases.rs').read_text())


def apply():
    failure=(HERE/'red.log').read_text()
    require('static evaluation was not saved' in failure and '2 passed; 1 failed' in failure)
    code=FILE.read_text()
    before='''                let bonus = 24
                    * (i32::from(lifts::active(b, b.side))
                        - i32::from(lifts::active(b, 1 - b.side)));
                let base = self.evaluator.search_score(b) + bonus;
'''
    require(code.count(before)==1)
    FILE.write_text(code.replace(before,'                let base = self.scores.score(&mut self.evaluator, b);\n'))


if __name__=='__main__':
    {'setup':setup,'apply':apply}[sys.argv[1]]()
