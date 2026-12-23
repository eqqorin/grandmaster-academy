// Exercise the real worker with a synthetic cache and fake network.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const scope='https://academy.test/',prefix='gm-academy:'+scope+':';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
function make(){
  const events={},removed=[],installed=[],saved=new Map(),fetches=[];
  const temp={
    self:{registration:{scope},clients:{claim(){}},skipWaiting(){},addEventListener:(name,cb)=>events[name]=cb},
    caches:{
      keys:async()=>[prefix+'141',prefix+'142',prefix+'143',prefix+'144',prefix+'145',prefix+'146',prefix+'147',prefix+'148',prefix+'150',prefix+'151',prefix+'152',prefix+'153',prefix+'154',prefix+'155',prefix+'156','outside'],
      delete:async name=>removed.push(name),
      open:async name=>{
        assert.equal(name,prefix+'156');
        return {
          addAll:async requests=>installed.push(...requests.map(r=>r.url.slice(scope.length))),
          put:async(r,res)=>saved.set(r.url,res),
          match:async r=>saved.get(r.url)?.clone()
        };
      }
    },
    importScripts(){},URL,Request,Response,AbortController,clearTimeout,setTimeout,
    fetch:async(r,args)=>{fetches.push([r.url,args]);return new Response('test')}
  };
  vm.runInNewContext(read('sw.js')+';globalThis.files142=files;',temp);
  async function send(key,request){
    const wait=[];let result=null;
    events[key]({waitUntil:p=>wait.push(p),request,respondWith:p=>result=p});
    await Promise.all(wait);return result;
  }
  return {files:temp.files142,send,removed,installed,fetches};
}
test('v156 shell warms only essential assets, leaves unrelated caches alone and lists each new module',async()=>{
  const {files,send,removed,installed}=make();
  await send('install');await send('activate');
  assert.deepEqual(removed,[prefix+'141',prefix+'142',prefix+'143',prefix+'144',prefix+'145',prefix+'146',prefix+'147',prefix+'148',prefix+'150',prefix+'151',prefix+'152',prefix+'153',prefix+'154',prefix+'155']);
  assert.ok(installed.includes('workspace140.css?v=154'));
  assert.ok(files.includes('connection146.js')&&installed.includes('connection146.css'));
  assert.ok(files.includes('review.js?v=145')&&files.includes('review145.js'));
  assert.ok(installed.includes('board-access144.js')&&installed.includes('board-access144.css'));
  assert.ok(installed.every(v=>!v.includes('masters142')&&!v.includes('curriculum-bank')&&!v.includes('positions143')));
  const html=read('index.html');
  for(const name of ['workspace140.js?v=153','workspace140.css?v=154']){
    assert.ok(html.includes(name));assert.ok(files.includes(name));
  }
  for(const path of ['workspace140.js','workspace140.css','coach140.js','coach-focus153.js','weekly142.js','archive142.js','curriculum142.js','positions143.js','my-positions143.js','analysis144.js','multi-engine144.js','review145.js']){
    for(const [,url] of read(path).matchAll(/['"]\.\/([^'"]+\.(?:m?js|css)(?:\?v=\d+)?)['"]/g)){
      assert.ok(files.includes(url),path+' missing '+url);
    }
  }
  assert.equal(files.filter(v=>v.startsWith('assets/masters142/games-')).length,102);
  assert.ok(files.includes('assets/positions143/manifest.json'));
  assert.ok(!files.some(v=>v.endsWith('.bin')));
});
test('public game data caches on first use, credentials, peer information and non-public data bypass cache',async()=>{
  const {send,fetches}=make();
  const get=(url,headers={})=>send('fetch',new Request(scope+url,{headers}));
  assert.equal(await get('rest/v1/rpc/academy_peers142'),null);
  assert.equal(await get('assets/masters142/games-102.json'),null);
  assert.equal(await get('assets/positions143/0.bin'),null);
  assert.equal(await get('assets/masters142/index.json',{authorization:'fixture'}),null);
  assert.equal(await get('assets/masters142/index.json',{apikey:'fixture'}),null);
  assert.equal(fetches.length,0);
  for(let i=0;i<2;i++)assert.equal(await (await get('assets/masters142/games-101.json')).text(),'test');
  assert.equal(fetches.length,1);assert.equal(fetches[0][1].credentials,'omit');
  await get('training.js?v=123');assert.equal(fetches.at(-1)[1].cache,'reload');
  await get('online.js?v=125');assert.equal(fetches.at(-1)[1].cache,'reload');
  await get('extra97.js?v=97');assert.equal(fetches.at(-1)[1].cache,'reload');
});

