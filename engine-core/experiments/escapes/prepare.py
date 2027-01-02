"""Build in a clean temporary directory. No changes to shipped Rust or browser files."""
from pathlib import Path
from hashlib import sha256
import shutil
import subprocess as sp
import sys

HERE=Path(__file__).resolve().parent
PARENT=HERE.parent/'lifts'/'prepare.py'
IDS={
    'Cargo.toml':'83880972c7030638fc16e16dc2e4f669765e780a9294cc0f4b9e8ebf26f57a25',
    'src/lib.rs':'ce6df179c34b2385e72667353b33711849f08f12c08ff10b5934965f9203b98d',
    'src/search.rs':'3c1f1d3c911b1159ccd98f768fb76f5e17c07de3f44fafe464df2f038cf22df9',
    'src/eval.rs':'e9ca6552b8c56f512d9b44a437292a8d0ac4fd4f7a4adbca35f04486dbb5438e',
}


def apply(path,name,changes):
    f=path/name
    old=f.read_bytes()
    if sha256(old).hexdigest()!=IDS[name]:
        raise ValueError(name)
    text=old.decode()
    for needle,after in changes:
        if text.count(needle)!=1:
            raise ValueError(needle)
        text=text.replace(needle,after)
    f.write_text(text)


def assemble(workspace,label):
    if sha256(PARENT.read_bytes()).hexdigest()!='11b8fc54647e021353483560cce9b2e1d089511944a127eb44e88a50a45ea903':
        raise ValueError('Parent changed')
    features={'order':['escape-order'],'value':['escape-value'],'both':['escape-order','escape-value']}[label]
    dest=workspace/label
    dest.mkdir()
    sp.run([sys.executable,PARENT,dest,'combined'],check=True)
    path=dest/'combined/shelter'
    apply(path,'Cargo.toml',[('[features]',f'[features]\ndefault = {features}\nescape-order = []\nescape-value = []')])
    apply(path,'src/lib.rs',[('mod board;','mod board;\nmod escapes;')])
    shutil.copyfile(HERE/'escapes.rs',path/'src/escapes.rs')
    if 'escape-order' in features:
        apply(path,'src/search.rs',[
            ('        b.generate(captures_only, |mv| {','''        let saving = if captures_only {
            crate::escapes::Escapes::default()
        } else {
            crate::escapes::Escapes::collect(b)
        };
        b.generate(captures_only, |mv| {'''),
            ('            } else if lifts::develops(b, mv) {','''            } else if saving.rescues(b, mv) {
                320_000
            } else if lifts::develops(b, mv) {'''),
            ('&& candidate.priority != 310_000','&& !matches!(candidate.priority, 310_000 | 320_000)'),
        ])
    if 'escape-value' in features:
        apply(path,'src/eval.rs',[
            ('        let phase = activity(b, entry.info, &mut emit);','''        if SEARCH {
            let mut threats = crate::escapes::Threats::new(b, entry.info.attacks);
            let phase = activity_with(b, entry.info, &mut emit, |c, k, a| threats.add(c, k, a));
            let base = sign(b.side) * score.tapered(phase);
            return (base + threats.score(b)).clamp(-28000, 28000);
        }
        let phase = activity(b, entry.info, &mut emit);'''),
        ])


if __name__=='__main__':
    assemble(Path(sys.argv[1]).resolve(),sys.argv[2])
