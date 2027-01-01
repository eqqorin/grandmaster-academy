"""Generate the three candidates from a fixed historical firstpass checkout."""
import json
from pathlib import Path
import shutil
import sys
from hashlib import sha256

HERE=Path(__file__).resolve().parent
BASE=HERE.parent/'firstpass'
PREV=HERE.parent/'rootcost'
ARMS=('pawns','witness','both')


def require(value):
    if not value:
        raise ValueError('frontier experiment invariant')


def load(path):
    return json.loads(path.read_text())


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def prepare(parent, folder):
    require(digest(parent/'target/release/uci')==load(PREV/'screen.json')['engines'][3])
    for name, pin in load(BASE/'tests.json')['trial_sources'].items():
        require(digest(parent/'src'/name)==pin)
    target=folder/'trial'
    target.mkdir()
    for name in ('src','net','tests','weights','book'):
        shutil.copytree(parent/name,target/name)
    for name in ('Cargo.toml','Cargo.lock','build.rs','kpk_gen.rs'):
        shutil.copyfile(parent/name,target/name)
    return target/'src/movegen.rs'


def write(parent, folder, mode):
    code=(parent/'src/movegen.rs').read_text()
    tests=(HERE/'checks.rs').read_text()
    if mode=='red':
        path=prepare(parent,folder)
        probe='''
#[cfg(test)]
impl Board {
    fn tactical_pawns(&self) -> u64 { self.pieces[self.side][P] }
    fn proven_move(&self) -> bool { self.free_push() }
}
'''
        path.write_text(code+probe+tests)
        return
    require(mode in ARMS)
    red=(folder/'red.log').read_text()
    require('wrong pawn source mask' in red and 'wrong move witness' in red)
    path=folder/'trial/src/movegen.rs'
    if mode!='both':
        directory=folder/mode
        directory.mkdir()
        path=prepare(parent,directory)
    pawns=(HERE/'pawns.rs').read_text()
    witness=(HERE/'witness.rs').read_text()
    if mode in ('pawns','both'):
        key='            let mut sources = self.pieces[c][kind];'
        require(code.count(key)==1)
        code=code.replace(key,'''            let mut sources = if tactical && kind == P {
                self.tactical_pawns()
            } else {
                self.pieces[c][kind]
            };''')
    else:
        pawns='#[cfg(test)]\n'+pawns
    if mode in ('witness','both'):
        lo=code.index('    // A pawn outside')
        hi=code.index('    pub(crate) fn generate(',lo)
        code=code[:lo]+code[hi:]
        search=path.parent/'search.rs'
        src=search.read_text()
        require(src.count('b.free_push()')==4)
        search.write_text(src.replace('b.free_push()', 'b.proven_move()'))
    else:
        witness='#[cfg(test)]\n'+witness.replace('impl Board {','#[cfg(test)]\nimpl Board {')
    path.write_text(code+'\n'+pawns+'\n'+witness+'\n'+tests)


if __name__=='__main__':
    write(Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3])
