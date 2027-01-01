"""Copy the frozen firstpass build. Modify the scratch copy only."""
from pathlib import Path
import shutil
import sys
from examples import HERE, OLD, digest, require, load

EVAL='71605171c9cd7d749ff1e8a341e6e3f9eea541660f714ebdfbd281d5cc3a391b'
PARAMS='4d525e4bc09097bf09d854c2409d78e033282f6f9e7a6627281aa4daeea9e683'
FAKE="""pub const PAIR_PARAMS: EvalParams = {
    let mut copy = seed();
    copy.weights[ISOLATED] = Weight::new(150, 170);
    copy
};
"""
EMPTY='pub const PAIR_PARAMS: EvalParams = seed();\n'
LIFT="""
#[doc(hidden)]
pub fn pair_lift(b: &Board) -> i32 {
    24 * (i32::from(lifts::active(b, b.side)) - i32::from(lifts::active(b, 1 - b.side)))
}
"""


def change(text,edits):
    for before,after in edits:
        require(text.count(before)==1)
        text=text.replace(before,after)
    return text


def copy(parent,work):
    require(digest(parent/'target/release/uci')==load(OLD/'screen.json')['engines'][1])
    for name,key in load(OLD/'tests.json')['trial_sources'].items():
        require(digest(parent/'src'/name)==key)
    require(digest(parent/'src/eval.rs')==EVAL and digest(parent/'src/params.rs')==PARAMS)
    trial=work/'trial'
    trial.mkdir()
    for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
        shutil.copyfile(parent/f,trial/f)
    for d in ('src','tests','net','book','weights'):
        shutil.copytree(parent/d,trial/d)
    root=trial/'src'
    with (root/'search.rs').open('a') as f:
        f.write(LIFT)
    (root/'bin/coefficients.rs').write_text((HERE/'coefficients.rs').read_text())
    (root/'pair_params.rs').write_text(FAKE)
    code=(root/'eval.rs').read_text()
    lo=code.index('    fn cached<const SEARCH')
    hi=code.index('\n/// Uncached path',lo)
    core=code[lo:hi]
    require(core.count('PARAMS.weights[i]')==2)
    core=core.replace('PARAMS.weights[i]','weights[i]')
    core=change(core,[('        let entry = &mut self.cache', '''        let weights = if SEARCH { &PAIR_PARAMS.weights } else { &PARAMS.weights };
        let entry = &mut self.cache''')])
    (root/'eval.rs').write_text(code[:lo]+core+code[hi:]+'\ninclude!("pair_params.rs");\n\n'+
                               (HERE/'separation.rs').read_text())


def fix(work):
    root=work/'trial/src'
    require('pawn cache contamination' in (work/'red.log').read_text())
    file=root/'eval.rs'
    require((root/'pair_params.rs').read_text()==FAKE)
    file.write_text(change(file.read_text(),[
        ('struct PawnEntry {\n    key: u64,','struct PawnEntry {\n    key: u64,\n    search: bool,'),
        ('!entry.valid || entry.key != b.pawn_key','!entry.valid || entry.search != SEARCH || entry.key != b.pawn_key'),
        ('                key: b.pawn_key,','                key: b.pawn_key,\n                search: SEARCH,')
    ]))


if __name__=='__main__':
    parent,work=map(Path,sys.argv[2:])
    if sys.argv[1]=='--copy':
        copy(parent,work)
    elif sys.argv[1]=='--fix':
        fix(work)
    else:
        target=work/'trial/src/pair_params.rs'
        if sys.argv[1]=='--seed':
            require(target.read_text()==FAKE and '2 passed' in (work/'green.log').read_text())
            target.write_text(EMPTY)
        elif sys.argv[1]=='--trial':
            require(target.read_text()==EMPTY and digest(HERE/'weights.rs')==load(HERE/'selection.json')['weights'])
            target.write_text((HERE/'weights.rs').read_text())
        else:
            raise ValueError('unknown option')
