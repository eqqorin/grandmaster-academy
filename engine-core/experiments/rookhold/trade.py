"""Generate a scratch capture trial from the unchanged integrated control."""
from pathlib import Path
import sys
import subprocess as sp
import shutil
from promotion import HERE,require,digest

BASE='dfea215852fcecfc1aeaeb323531f5e1977a556b'


def change(code,a,b):
    require(code.count(a)==1)
    return code.replace(a,b)


def flags(w):
    # Reuse pass zero (the pessimistic boundary for the rook). Keep the
    # original C++ sources frozen for exact replay of the earlier trials.
    w.mkdir()
    solver=(HERE/'generate.cpp').read_text()
    solver=change(solver,'pass<3','pass<1')
    solver=change(solver,'!pass && state[i]==draw','!pass && state[i]==black')
    solver=change(solver,'draw flags','rook win flags')
    solver=change(solver,'if (argc!=5)','if (argc!=3)')
    # KxQ can leave an undefended rook or a stalemated king.
    solver=change(solver,'if (!covered && (king[b]&bit(q))) return black;',
                  'if (!covered && (king[b]&bit(q))) return no_pawn(w,q,r);')
    (w/'generate.cpp').write_text(solver)
    audit=(HERE/'validate.cpp').read_text()
    audit=change(audit,'known+=v==2;', 'known+=v==(i%2 ? 4u : 0u);')
    audit=change(audit,'marked && v!=2','marked && v!=(i%2 ? 4u : 0u)')
    (w/'validate.cpp').write_text(change(audit,'draws','wins'))


def trial(w):
    root=w/'trial'
    root.mkdir()
    paths=['engine-core/'+f for f in ('src','tests','examples','Cargo.lock','Cargo.toml',
           'kpk_gen.rs','kppk_gen.rs','build.rs','weights','book','net')]
    sp.run(['tar','xf','-','--strip-components=1','-C',root],
           input=sp.check_output(['git','archive',BASE,'--',*paths]),check=True)
    shutil.copyfile(w/'wins.bin',root/'wins.bin')
    src=root/'src'
    hold=(HERE/'hold.rs').read_text().split('#[cfg(test)]')[0]
    hold=hold.replace('HOLD','WINS').replace('draws.bin','wins.bin').replace('drawn','won_capture')
    hold=change(hold,'    let pawns =', '''    // Only a rook-side capture leaving the pawn side on move.
    if side != b.side || b.half != 0 {
        return false;
    }
    let pawns =''')
    (src/'win.rs').write_text(hold.rstrip()+'\n'+(HERE/'win_test.rs').read_text())
    with (src/'lib.rs').open('a') as f:
        print('\nmod win;',file=f)
    path=src/'search.rs'
    code=change(path.read_text(),'    let score = crate::kpk::evaluate(b)?;',
                '''    let score = if crate::win::won_capture(b) {
        -12000
    } else {
        crate::kpk::evaluate(b)?
    };''')
    path.write_text(code)
    e=src/'search/emergency.rs'
    original=e.read_text()
    after=change(original,'            let score = gain * 16',
                 '''            let win = capture.is_some() && crate::win::won_capture(b);
            let score = i32::from(win) * 100000
                + gain * 16''')
    e.write_text(after)
    return digest(e)


def scanner(w):
    p=w/'scanner'
    shutil.copytree(w/'trial',p,ignore=shutil.ignore_patterns('target','wasmcheck'))
    root=p/'src'
    original=sp.check_output(['git','show',BASE+':engine-core/src/search/emergency.rs'])
    (root/'search/original.rs').write_bytes(original)
    grid=HERE.parent/'dispatch'
    reader=(grid/'grid.rs').read_text().replace('first_legal, ','original, ')
    reader=change(reader,'encode(first_legal(&mut b)','encode(original::select(&mut b)')
    (root/'search/grid.rs').write_text(reader)
    (root/'bin/scan.rs').write_text((grid/'scan.rs').read_text())
    with (root/'search.rs').open('a') as f:
        print('\nmod original;\npub mod grid;',file=f)


if __name__=='__main__':
    folder=Path(sys.argv[1])
    if sys.argv[2]=='--flags':
        flags(folder)
    elif sys.argv[2]=='--trial':
        print(trial(folder))
        scanner(folder)
    else:
        raise ValueError('mode')
