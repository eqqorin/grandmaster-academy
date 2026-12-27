// Run with Node 24: node --experimental-vm-modules fixture/recovery-test.mjs
// Deterministic k6 API doubles. Loads the unmodified script as a module. No HTTP or database.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = readFileSync(new URL('../supabase-load-test.js', import.meta.url), 'utf8');
const id='00000000-0000-4000-8000-000000000001';
const ok = value => ({ status:200, json:()=>value });
const timeout = () => ({ status:504, json:()=>({code:'PGRST003'}) });

for (const fault of ['progress', 'beforeCommit', 'afterCommit', 'readback', 'reconcile', 'differentEvent']) {
  const db=[], cycles=[], pulls=[];
  let iteration=0;
  class Counter {
    constructor(name) { this.name=name; }
    add(value) { if (this.name==='successful_cycles') cycles.push(value); }
  }
  const http = {
    expectedStatuses:()=>null,
    get:()=>iteration===20 && fault==='progress' ? timeout() :
      ok([{owner:id,modified:'2026-12-26T00:00:00Z',revision:1}]),
    post(url, message, options) {
      const {op,args}=JSON.parse(message);
      assert.equal(args.owner,id);
      if (op==='pull') {
        pulls.push([iteration, args.after, options.tags.op]);
        if (iteration===20 && ['readback','reconcile','differentEvent'].includes(fault)) return timeout();
        if (iteration===21 && fault==='reconcile') return timeout();
        if (iteration===21 && fault==='differentEvent') return ok({rows:[{...db[20],body:{...db[20].body,title:'unrelated'}}]});
        return ok({rows:db.filter(r=>r.seq>args.after).slice(0,16)});
      }
      assert.equal(op,'puzzle');
      if (iteration===20 && fault==='beforeCommit') return timeout();
      db.push({seq:db.length+1,kind:'puzzle',body:args.data});
      return iteration===20 && fault==='afterCommit' ? timeout() : ok({ack:args.key});
    }
  };
  const modules={
    'k6/http':{default:http},
    k6:{sleep:()=>{},check:(value,validators)=>Object.values(validators).every(fn=>fn(value))},
    'k6/execution':{default:{vu:{idInTest:1,get iterationInScenario(){return iteration;}}}},
    'k6/encoding':{default:{}},
    'k6/data':{SharedArray:class {constructor(name,create){return create();}}},
    'k6/metrics':{Counter,Rate:Counter}
  };
  const context=vm.createContext({__ENV:{LOAD_TARGET:'fixture',FIXTURE_KEY:'fixture-'+'0'.repeat(32)}});
  const main=new vm.SourceTextModule(source,{context});
  await main.link(name=>{
    const values=modules[name];
    return new vm.SyntheticModule(Object.keys(values),function(){
      for (const [key,value] of Object.entries(values)) this.setExport(key,value);
    },{context});
  });
  await main.evaluate();
  for (iteration=0;iteration<24;iteration++) main.namespace.default({run:'control'});
  const extra=['reconcile','differentEvent'].includes(fault);
  assert.equal(cycles.length,24);
  assert(cycles.slice(0,20).every(Boolean));
  assert.deepEqual(cycles.slice(20),[false,!extra,true,true]);
  assert.equal(db.length,24-Number(extra)-Number(['progress','beforeCommit'].includes(fault)));
  assert.equal(new Set(db.map(x=>x.body.title)).size, db.length);
  assert.equal(pulls.filter(p=>p[2]==='baseline').length,1);
  assert(pulls.filter(p=>p[0]>20).every(p=>p[1]>=20));
  console.log('PASS', fault, 'after 20 saves. Last four cycle outcomes:', cycles.slice(20).join(', '));
}
