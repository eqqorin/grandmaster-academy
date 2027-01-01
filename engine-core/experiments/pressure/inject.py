"""Build only in a separate, disposable archive. Match original packed and new four-unit versions."""
from pathlib import Path
import subprocess as sp,sys,json,hashlib

HERE=Path(__file__).resolve().parent
base='ae92aa24d73374dced33481aa0fcbbeacb2c0ca3'
site='92412f5862a96fa187380917cc1b98ac3d91fd33'
side='ce4ad518b31d655e5179b7bc55e16f93160ecd29'
def blob(commit,name):return sp.check_output(['git','show',commit+':engine-core/'+name])
def old_source(d):
    old=d/'original'
    (old/'src/eval').mkdir(parents=True)
    (old/'src/eval.rs').write_bytes(blob(site,'src/eval.rs'))
    for item in ('net','packed'):
        sp.run(['patch','-s','-p1'],cwd=old,input=blob(side,'experiments/kingnet/'+item+'.patch'),check=True)
    return (old/'src/eval/kingnet.rs').read_text()

def generate(work,tag,fit):
    folder=work/tag
    folder.mkdir()
    names=['build.rs','kpk_gen.rs','kppk_gen.rs','Cargo.toml','Cargo.lock','book','net','weights','src','tests','examples']
    archive=sp.check_output(['git','archive',base,'--',*['engine-core/'+n for n in names]])
    sp.run(['tar','xf','-','--strip-components=1','-C',folder],input=archive,check=True)
    src=folder/'src'
    old=old_source(folder)
    if tag=='packed': model=old
    else:
        assert tag=='compact'
        h=fit['variants'][fit['selected']]
        cols=h['features']
        bounds=[1,16,8,16,16,16,16,27,27,27,8,8,8,15,15,15,15,15,15,8,32,32,15,8]
        model=old.split('const W:')[0]
        assert model.count('fn inputs(')==1
        for name,rust_type,v in (
            ('WIDTH','usize',len(cols)),('INDEX','[usize; WIDTH]',cols),
            ('BOUNDS','[i32; WIDTH]',[bounds[k] for k in cols]),
            ('WEIGHTS','[[i32; 4]; WIDTH]',h['w']),('BIAS','[i32; 4]',h['bias']),('OUT','[i32; 4]',h['out'])):
            model+='const '+name+': '+rust_type+' = '+str(v)+';\n'
        model+=(HERE/'four.rs').read_text()
    (src/'eval/fitted.rs').write_text(model)
    path=src/'eval.rs'
    text=path.read_text()
    mark='        let phase = activity(b, entry.info, &mut emit);'
    assert text.count(mark)==1
    body="""        if SEARCH && b.pieces[0][Q] != 0 && b.pieces[1][Q] != 0 {
            let mut map = [fitted::Control::default(); 2];
            let mut zones = [0u64; 2];
            for c in 0..2 {
                let sq = b.pieces[c][K].trailing_zeros() as usize;
                let ring = attacks(K, sq, 0);
                map[c].add(P, entry.info.attacks[c], 0);
                map[c].add(K, ring, 0);
                zones[1 - c] = ring | b.pieces[c][K];
            }
            let phase = activity_with(b, entry.info, &mut emit,
                |c, kind, mask| map[c].add(kind, mask, zones[c]));
            let pressure = fitted::score([0,1].map(|c| fitted::inputs(b,c,&map)));
            score.mg += pressure;
            return sign(b.side) * score.tapered(phase).clamp(-28000,28000);
        }
"""
    path.write_text(text.replace('pub const MAX_PHASE:', 'mod fitted;\n\npub const MAX_PHASE:').replace(mark,body+mark))
    sp.run(['rustfmt','--edition','2021',str(src/'eval/fitted.rs')],check=True)
    print(tag,hashlib.sha256((src/'eval/fitted.rs').read_bytes()).hexdigest())

if __name__=='__main__':
    d=Path(sys.argv[1])
    generate(d,sys.argv[2],json.loads((d/'fit.json').read_text()))
