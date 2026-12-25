import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../account.js',import.meta.url),'utf8');
const part=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const store=new Map();
const api=vm.runInNewContext([
 part('const keys = [','function restore('),
 part('function canonical(','function resetAutoSync('),
 part('function reconcile246(','function mergeRevision246('),
 '({snapshot,validate,reconcile246})'
].join('\n'),{localStorage:{getItem:k=>store.get(k)},window:{academyLocalProfile:'fixture'}});
test('Older Academy Climb titles sync as categories without losing earned credit',()=>{
 const study={wins:{},tries:{},days:{'2026-01-01':1},rating:1000};
 const base=api.snapshot();
 for(const [key,title] of [['climb204-a0','Your first move'],['unit37','Clear the first rank'],['climb264-king-route','Calculation test 1']]){
   study.wins[key]='2026-01-01';
   study.tries[key]={theme:title,total:3,errors:7,clean:1};
 }
 const original=JSON.stringify(study);
 store.set('gm-study',original);
 const saved=api.validate(api.snapshot());
 assert.equal(store.get('gm-study'),original);
 for(const row of Object.values(saved['gm-study'].tries)){
   assert.equal(row.theme,'courses');
   assert.equal(row.errors,7);
 }
 const merged=api.reconcile246(base,saved,JSON.parse(JSON.stringify(saved)));
 assert.equal(merged['gm-study'].tries.unit37.total,3);
 assert.equal(merged['gm-study'].days['2026-01-01'],1);
 assert.equal(merged['gm-study'].wins['climb204-a0'],'2026-01-01');
 study.tries.other={theme:'Invalid theme',total:1,errors:0,clean:1};
 store.set('gm-study',JSON.stringify(study));
 assert.throws(()=>api.validate(api.snapshot()),/Invalid or unsupported/);
});