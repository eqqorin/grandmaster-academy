import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const read = name => JSON.parse(readFileSync(new URL(name,import.meta.url)));
const path=resolve(process.argv[2],'wasmcheck/wasm/gma_engine');
const wasm=await import(pathToFileURL(path+'.js'));
const bytes=readFileSync(path+'_bg.wasm');
await wasm.default({module_or_path:bytes});
const report={wasm:createHash('sha256').update(bytes).digest('hex'),sets:{}};
const inputs=JSON.parse(readFileSync(process.argv[3]));
for (const group of ['keys','reserve','fresh']){
    const prefix=group==='keys'?'':group+'-';
    const {engine,nodes,rows}=read(prefix+'capture.json');
    const {keys}=read(group+'.json');
    assert.equal(rows.length,keys.length);
    const changes=new Map(read('captured.json')[group].changes.map(v=>[v.key,v]));
    let matched=0,recovered=0;
    for(const [i,[used,depth,,line]] of rows.entries()){
        const key=keys[i];
        if(!key.startsWith('03')) continue;
        const fen=inputs[key],pv=line.split(' ');
        const v=wasm.search_worker(fen,[],64,10000,nodes,0,false,'',undefined,false,0);
        assert.deepEqual([v.bestMove,v.nodes,v.depth,v.pv.slice(0,pv.length)], [pv[0],used,depth,pv], key);
        if (changes.has(key)){
            const moved=changes.get(key);
            assert.equal(moved.fen,fen);
            assert.equal(moved.after,moved.best);
            recovered++;
        }
        matched++;
    }
    assert.equal(matched,768);
    assert.equal(recovered,changes.size);
    if(report.engine) assert.equal(engine,report.engine);
    report.engine=engine;
    report.sets[group]={matched,recovered};
}
console.log(JSON.stringify(report,null,2));
