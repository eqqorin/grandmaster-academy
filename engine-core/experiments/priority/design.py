"""Create a native/WASM scratch copy of firstpass. Keep evaluation byte-for-byte."""
import sys,shutil
from pathlib import Path
from sampling import HERE,BASE,digest,require,load

ORIGINAL={'search.rs':'1cecd66e13a0c5452493dc337d2201a7f742d4bcf1ccff37e981488b00801aaa',
          'escapes.rs':'182180913151593ce4513e03a62b5dd1ee06e37c4a04cf71931f106b535744e1',
          'eval.rs':'71605171c9cd7d749ff1e8a341e6e3f9eea541660f714ebdfbd281d5cc3a391b'}


def change(s,a,b):
    require(s.count(a)==1)
    return s.replace(a,b)


def copy(parent,work):
    require(digest(parent/'target/release/uci')==load(BASE/'screen.json')['engines'][1])
    for name,sha in {**load(BASE/'tests.json')['trial_sources'],**ORIGINAL}.items():
        require(digest(parent/'src'/name)==sha)
    require(digest(HERE/'weights.rs')==load(HERE/'selection.json')['weights'])
    trial=work/'trial'
    trial.mkdir()
    for f in ('Cargo.lock','Cargo.toml','build.rs','kpk_gen.rs'):
        shutil.copyfile(parent/f,trial/f)
    for d in ('src','tests','net','book','weights'):
        shutil.copytree(parent/d,trial/d)
    src=trial/'src'
    p=src/'escapes.rs'
    code=change(p.read_text(),'    forbidden: u64,','''    forbidden: u64,
    foe: u64,
    foe_pawns: u64,
    friendly: u64,
    our_pawns: u64,''')
    code=change(code,'            from: map.targets(b, b.side),','''            from: map.targets(b, b.side),
            foe: map.0[1 - b.side].all,
            foe_pawns: map.0[1 - b.side].pawn,
            friendly: map.0[b.side].all,
            our_pawns: map.0[b.side].pawn,''')
    marker='#[cfg(test)]\nmod tests {'
    p.write_text(change(code,marker,(HERE/'prior.rs').read_text()+'\n'+marker))
    for dst,name in [('bin/prior_probe.rs','probe.rs'),('prior_weights.rs','weights.rs')]:
        shutil.copyfile(HERE/name,src/dst)
    for dst,name in [('lib.rs','export.rs'),('search.rs','ordering.rs')]:
        with (src/dst).open('a') as out:
            out.write('\n'+(HERE/name).read_text())


def enable(work):
    failed=(work/'red.log').read_text()
    require('history prior absent' in failed and '2 passed; 1 failed' in failed)
    p=work/'trial/src/search.rs'
    p.write_text(change(p.read_text(),'                self.history[b.side][code as usize] + bonus',
          '''                let learned = if ply <= 3 { saving.prior(b, mv) } else { 0 };
                self.history[b.side][code as usize] + bonus + learned'''))


def preserve_endings(work):
    # Preserve firstpass tie breaks within its existing five-man tablebase range.
    text=(work/'unguarded.log').read_text()
    require('mate_in_two_and_signed_distance_for_defender ... FAILED' in text)
    require('left: Some("f6f7")' in text and 'right: Some("f1g1")' in text)
    p=work/'trial/src/search.rs'
    old='        b.generate(captures_only, |mv| {'
    s=change(p.read_text(),old,'''        let use_prior = ply <= 3 && (b.occ[0] | b.occ[1]).count_ones() > 5;
'''+old)
    p.write_text(change(s,'let learned = if ply <= 3','let learned = if use_prior'))


if __name__=='__main__':
    if sys.argv[1]=='--copy':
        copy(*map(Path,sys.argv[2:]))
    elif sys.argv[1]=='--enable':
        enable(Path(sys.argv[2]))
    elif sys.argv[1]=='--preserve-endings':
        preserve_endings(Path(sys.argv[2]))
    else:
        raise ValueError('mode')
