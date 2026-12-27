import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../landing86.js',import.meta.url),'utf8');
const section=source.slice(source.indexOf('async function startupStyles329'),source.indexOf('  let loading;'));
for(const [label,member,installed] of [['installed member',true,true],['browser',true,false],['guest',false,true]]){
  test(label+' stylesheet wait',async()=>{
    let finish,timer,cleared=0,calls=0;
    const styles=new Promise(resolve=>{finish=resolve});
    const run=Function('prepareStyles','member','window','setTimeout','clearTimeout',
      section+';return startupStyles329')(()=>{calls++;return styles},member,
      {academySession108:{installed}},(fn,ms)=>{assert.equal(ms,3000);timer=fn;return 1},
      id=>{assert.equal(id,1);cleared++});
    let completed=0;
    const pending=run().then(()=>completed++);
    await Promise.resolve();
    assert.equal(completed,0);
    if(member&&installed)timer();
    else {assert.equal(timer,undefined);finish()}
    await pending;
    finish();
    await Promise.resolve();
    assert.equal(completed,1);
    assert.equal(calls,1);
    assert.equal(cleared,member&&installed?1:0);
    if(member&&installed){
      await run();
      assert.equal(cleared,2);
    }
  });
}
