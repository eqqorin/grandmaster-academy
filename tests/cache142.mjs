import {compact, sheets} from '../styles122.mjs';
// Exercise the real worker with a synthetic cache and fake network.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const scope='https://academy.test/',prefix='gm-academy:'+scope+':';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const member=read('member220.html');
const version=read('vitals282.mjs').match(/const build=(\d+);/)?.[1];
assert.ok(version,'internal build number is required');
assert.ok(read('sw.js').includes('prefix + "'+version+'"'));
for(const html of [member,read('index.html'),read('academy-shell.html')])assert.doesNotMatch(html,/<footer[^>]*>[\s\S]*?· v\d+/);
const oldNames=['141','142','143','144','145','146','147','148','150','151','152','153','154','155','156','157','158','159','160','161','162','163','164','165','166','167','168','169','170','171','172','173','174','175','176','177',...Array.from({length:Math.max(0,Number(version)-178)},(_,i)=>String(178+i))];
function make(){
  const events={},removed=[],installed=[],saved=new Map(),packs=new Map([[scope+'assets/packs97/p000-000000000000.json',new Response('retired')]]),fetches=[];
  const temp={
    self:{registration:{scope},clients:{claim(){}},skipWaiting(){},addEventListener:(name,cb)=>events[name]=cb},
    caches:{
      keys:async()=>[...oldNames.map(n=>prefix+n),prefix+version,prefix+'puzzle-packs-v1','outside'],
      delete:async name=>removed.push(name),
      open:async name=>{
        assert.ok([prefix+version,prefix+'puzzle-packs-v1'].includes(name));
        const entries = name.endsWith('puzzle-packs-v1') ? packs : saved;
        return {
          addAll:async requests=>installed.push(...requests.map(r=>r.url.slice(scope.length))),
          put:async(r,res)=>entries.set(r.url,res),
          match:async r=>entries.get(r.url)?.clone(),
          keys:async()=>[...entries.keys()].map(url=>new Request(url)),
          delete:async r=>entries.delete(r.url)
        };
      }
    },
    importScripts(){},URL,Request,Response,AbortController,clearTimeout,setTimeout,
    fetch:async(r,args)=>{fetches.push([r.url,args]);return new Response('test')}
  };
  vm.runInNewContext(read('sw.js')+';globalThis.files142=files;globalThis.packs157=packFiles;',temp);
  async function send(key,request){
    const wait=[];let result=null;
    events[key]({waitUntil:p=>wait.push(p),request,respondWith:p=>result=p});
    await Promise.all(wait);return result;
  }
  return {files:temp.files142,packFiles:temp.packs157,send,removed,installed,fetches,packs};
}
test('First puzzle uses the new script even while the old worker controls navigation',async()=>{
  const {send,installed,files}=make();
  await send('install');
  // v290 precached /launch230.js without the medal handler. An exact URL match
  // would let that old script win before the replacement worker takes control.
  const script='launch230.js?v=323';
  for(const page of ['academy-shell.html','demo/index.html','puzzle/index.html']){
    const refs=[...read(page).matchAll(/<script[^>]+src="\/(launch230\.js[^"]*)"/g)];
    assert.deepEqual(refs.map(m=>m[1]),[script],page);
  }
  assert.ok(files.includes(script)&&installed.includes(script));
  assert.ok(!files.includes('launch230.js'));
  assert.match(read('launch230.js'),/window\.firstMate291\s*=/);
});
test('Current release shell warms only essential assets, leaves unrelated caches alone and lists each new module',async()=>{
  const {files,send,removed,installed,fetches}=make();
  await send('install');await send('activate');
  assert.deepEqual(removed,oldNames.map(n=>prefix+n));
  // Preloading game code during a logged-out visit would defeat the route split.
  // Verify the same assets are cached on first use and reused on second use.
  for(const path of ['sound.js?v=234','live-input.js?v=196','live-stream.js?v=196',
      'navigation.js?v=326','online.js?v=125','speed196.js','board-access144.js?v=180',
      'member220.html','setup220.html']){
    assert.ok(!installed.includes(path),path);
    assert.ok(files.includes(path),path);
    const before=fetches.length;
    for(let i=0;i<2;i++)assert.equal(await (await send('fetch',new Request(scope+path))).text(),'test');
    assert.equal(fetches.length,before+1,path);
  }
  assert.ok(!files.some(name=>/^(beta|playtest)/.test(name)));
  assert.doesNotMatch(read('academy-shell.html'),/id="(?:home|welcome81|coach|settings|gameReview|lounge96|access90)"/);
  assert.ok(installed.includes('first-mate291.js')&&read('account.js').includes('first-mate291.js'));
  assert.ok(installed.includes('workspace140.css?v=212'));
  for(const asset of ['support291.js','public291.css?v=323','home268.css?v=317','home268.js?v=335','base122.css?v=317','academy269.css?v=274','workspace269.css?v=325','locale90.js?v=291']){
    assert.ok(installed.includes(asset)&&read('academy-shell.html').includes(asset),'Theme asset in offline shell '+asset);
  }
  for(const name of ['quick/dm.woff2','quick/reader.woff2','quick/italic.woff2','quick/knight.svg']){
    assert.ok(installed.includes(name)&&read('academy-shell.html').includes(name),name+' used by the offline shell');
  }
  assert.ok(installed.includes('studio184.css?v=193')&&read('academy-shell.html').includes('studio184.css?v=193'));
  assert.ok(files.includes('navigation.js?v=326')&&member.includes('navigation.js?v=326'));
  assert.ok(files.includes('member269.js?v=293')&&member.includes('member269.js?v=293'));
  assert.ok(files.includes('connection146.js')&&installed.includes('connection146.css'));
  assert.ok(files.includes('read-deadline178.js')&&read('online.js').includes('./read-deadline178.js'));
  assert.ok(files.includes('review.js?v=195')&&files.includes('review145.js'));
  assert.ok(installed.includes('board-access144.css?v=167'));
  assert.ok(installed.every(v=>!v.includes('masters142')&&!v.includes('curriculum-bank')&&!v.includes('positions143')));
  const html=read('academy-shell.html')+member;
  assert.ok(files.includes('dashboard.js?v=327')&&html.includes('dashboard.js?v=327'));
  for(const path of ['lounge96.js','messages112.js','adult131.js','voice96.js']){
    assert.ok(!files.some(f=>f.split('?')[0]===path),path);
    assert.ok(![member,read('dashboard.js'),read('community.js'),read('contact.js'),read('routes118.js')].some(source=>source.includes(path)),path);
  }
  assert.doesNotMatch(member,/id="(?:adult131|voice96|lounge96|showLobby96|chatActions112|sheet96)"/);
  assert.ok(member.includes('id="chatBox"')&&files.includes('contact.js?v=123')&&read('online.js').includes('contact.js?v=123'));
  for(const name of ['friends266.js','friends266.css?v=267','grades266.mjs','comparison266.mjs','comparison266.css'])assert.ok(files.includes(name),name);
  assert.ok(read('academy-shell.html').includes('href="/friends266.css?v=267"'));
  assert.ok(read('navigation.js').includes('friendsTab266')&&read('community.js').includes('friends266.js'));
  assert.ok(member.includes('id="weeklyShortcut265"')&&files.includes('engage265.js')&&read('dashboard.js').includes('studyLink265'));
  assert.ok(installed.includes('features123.css?v=317')&&html.includes('features123.css?v=317'));
  assert.ok(read('features123.css').includes(compact(read('unread124.css'))));
  for(const [file,css] of sheets())assert.equal(read(file),css,file+' must exactly match its sources');
  for(const asset of ['academy122.css?v=317','community122.css?v=317','assets/review86.png?v=317']){
    assert.ok(files.includes(asset)&&html.includes(asset),asset);
  }
  assert.ok(files.includes('move-coach.js?v=176')&&read('arena.js').includes('move-coach.js?v=176'));
  assert.ok(files.includes('practice-bot139.js?v=177')&&files.includes('practice-entry167.js?v=196')&&files.includes('adaptive172.js'));
  assert.ok(read('arena.js').includes('./practice-bot139.js?v=177'));
  assert.ok(files.includes('practice-history177.js')&&read('arena.js').includes('./practice-history177.js')&&read('practice-bot139.js').includes('./practice-history177.js'));
  assert.ok(files.includes('arena.js?v=284')&&html.includes('arena.js?v=284'));
  for(const name of ['workspace140.js?v=195','workspace140.css?v=212']){
    assert.ok(html.includes(name));assert.ok(files.includes(name));
  }
  for(const path of ['workspace140.js','workspace140.css','arena.js','insights85.js','review-sample195.js','coach140.js','opening-coach182.js','coach-focus153.js','weekly142.js','archive142.js','tablebase-drill161.js','curriculum142.js','positions143.js','my-positions143.js','analysis144.js','decision194.js','multi-engine144.js','review145.js']){
    for(const [,url] of read(path).matchAll(/['"]\.\/([^'"]+\.(?:m?js|css)(?:\?v=\d+)?)['"]/g)){
      assert.ok(files.includes(url),path+' missing '+url);
    }
  }
  assert.equal(files.filter(v=>v.startsWith('assets/masters142/games-')).length,120);
  assert.ok(files.includes('assets/positions143/manifest.json?v=160'));
  assert.ok(!files.some(v=>v.endsWith('.bin')));
});
test('public game data caches on first use, credentials, peer information and non-public data bypass cache',async()=>{
  const {send,fetches}=make();
  const get=(url,headers={})=>send('fetch',new Request(scope+url,{headers}));
  assert.equal(await get('rest/v1/rpc/academy_peers142'),null);
  assert.equal(await get('assets/masters142/games-120.json'),null);
  assert.equal(await get('assets/positions143/0.bin'),null);
  assert.equal(await get('assets/masters142/index.json?v=160',{authorization:'fixture'}),null);
  assert.equal(await get('assets/masters142/index.json?v=160',{apikey:'fixture'}),null);
  assert.equal(fetches.length,0);
  for(let i=0;i<2;i++)assert.equal(await (await get('assets/masters142/games-119.json')).text(),'test');
  assert.equal(fetches.length,1);assert.equal(fetches[0][1].credentials,'omit');
  await get('training.js?v=123');assert.equal(fetches.at(-1)[1].cache,'reload');
  await get('online.js?v=125');assert.equal(fetches.at(-1)[1].cache,'reload');
  await get('coach140.js?v=195');assert.equal(fetches.at(-1)[1].cache,'reload');
  await get('extra97.js?v=97');assert.equal(fetches.at(-1)[1].cache,'reload');
  for(const module of ['analysis144.js','multi-engine144.js','positions143.js']){
    assert.equal(await (await get(module)).text(),'test');
    assert.equal(fetches.at(-1)[1].cache,'reload');
  }
});


test('a returning player gets compatible drawing controls before the new worker activates',async()=>{
  const {files,installed,send}=make();
  await send('install');
  assert.ok(installed.includes('board-motion.js'));
  assert.ok(read('move-guides225.js').includes("import './board-motion.js'"));
  // The previous worker serves its cached, unversioned guide while the
  // browser is already rendering the new HTML. Give both entry points a new URL.
  for(const path of ['growth240.css','move-guides225.js?v=318','move-guides225.css?v=318','pieces.js?v=318','landing86.js?v=335','assets/ground233.js?v=328']){
    assert.ok(installed.includes(path),path);
    assert.ok(read('academy-shell.html').includes('"'+path+'"'),path);
    if(path.startsWith('move-guides')||path.startsWith('pieces.js'))assert.ok(read('puzzle/index.html').includes('"../'+path+'"'),path);
  }
  for(const [parent,path] of [['landing86.js','guest227.js?v=238'],['guest227.js','live-input.js?v=238'],['guest227.js','premove.js?v=238']]){
    assert.ok(read(parent).includes('"./'+path+'"'),path);
    assert.ok(files.includes(path) && !installed.includes(path),path);
  }
});

test('hashed expansion packs remain cached across releases, with bounded allowlist and retry bypass',async()=>{
  const {send,fetches,packFiles,packs,installed}=make();
  assert.equal(packFiles.length,104);
  assert.equal(new Set(packFiles).size,104);
  assert.ok(packFiles.every(p=>/^assets\/packs97\/p\d{3}-[0-9a-f]{12}\.json$/.test(p)));
  const [pack]=packFiles,url=scope+pack;
  const request=(options={})=>new Request(url,options);
  await send('install');
  assert.ok(installed.every(path=>!packFiles.includes(path)));
  assert.equal(await send('fetch',request({headers:{authorization:'test'}})),null);
  assert.equal(await send('fetch',request({headers:{range:'bytes=0-10'}})),null);
  assert.equal(await send('fetch',new Request(scope+'assets/packs97/p000-000000000000.json')),null);
  assert.equal(await (await send('fetch',request())).text(),'test');
  assert.equal(fetches.length,1);
  await send('activate');
  assert.ok(packs.has(url));assert.equal(packs.size,1);
  assert.equal(await (await send('fetch',request())).text(),'test');
  assert.equal(fetches.length,1);
  packs.set(url,new Response('corrupt'));
  assert.equal(await (await send('fetch',request({cache:'reload'}))).text(),'test');
  assert.equal(fetches.length,2);
  assert.equal(fetches.at(-1)[1].cache,'reload');
  assert.equal(await (await send('fetch',request())).text(),'test');
  assert.equal(fetches.length,2);
});

test('each training entry and static dependency resolves to the same version as the offline cache',()=>{
  const {files}=make(),versions=new Map();
  const tracked=new Set(["online.js","coach99.js","dashboard.js","dna97.js","insights85.js","journey123.js","learn141.js","mentor80.js","personal84.js","puzzle-log99.js","rush.js","coach124.js","profiles124.js","training117.js","experience85.js","workspace140.js","academy.js","arena.js","previous97.js","weekly142.js","players.js","club117.js","growth115.js","puzzle-flow97.js"]);
  for(const url of files){
    const bare=url.split('?')[0];
    if(!tracked.has(bare))continue;
    assert.ok(!versions.has(bare),'multiple cache entries for '+bare);
    versions.set(bare,url);
  }
  assert.equal(versions.size,tracked.size);
  for(const url of files){
    const file=url.split('?')[0];
    if(!/^[a-zA-Z0-9-]+\.js$/.test(file))continue;
    for(const [,name,path] of read(file).matchAll(/["']\.\/(([\w-]+\.js)(?:\?v=[\w.-]+)?)["']/g)){
      if(tracked.has(path))assert.equal(name,versions.get(path),file+' must resolve '+path+' once');
    }
  }
  for(const [,name,path] of (read('academy-shell.html')+member).matchAll(/src="(([\w-]+\.js)(?:\?v=[\w.-]+)?)"/g)){
    if(tracked.has(path))assert.equal(name,versions.get(path),'shell '+path);
  }
});

test('public sheets precede the retained member sheets and are available offline',async()=>{
  const {send,installed}=make();
  await send('install');
  const html=read('academy-shell.html');
  for(const name of ['base122','academy122','features123','workspace269']){
    const file=name+'-public323.css';
    assert.ok(installed.includes(file),file);
    const offset=html.indexOf('href="/'+file+'"');
    assert.ok(offset>=0&&offset<html.indexOf(name+'.css?'));
    assert.ok(read(file).length>0&&read(file).length<read(name+'.css').length);
  }
});

test('first screen and replay loader are versioned and available offline',async()=>{
  const {send,installed}=make();
  await send('install');
  for(const name of ['first324.js','table93.js?v=324']){
    assert.ok(installed.includes(name),name);
    assert.ok(read('academy-shell.html').includes(name),name);
  }
});

test('member and daily boards share the offline fit control',async()=>{
  const {send,installed}=make();
  await send('install');
  assert.ok(installed.includes('fit203.js?v=325'));
  for(const html of [member,read('puzzle/index.html')])assert.ok(html.includes('fit203.js?v=325'));
});

test('Quick Play is the public root and its scripts are available offline', async()=>{
  const {send,installed}=make();
  await send('install');
  const publicHome=read('index.html');
  assert.equal((publicHome.match(/<section\s/g)||[]).length,3);
  assert.doesNotMatch(publicHome,/id="(?:home|welcome81|coach|settings|gameReview|lounge96|access90|landing86)"/);
  for(const name of ['quick/site.css','quick/dispatch.js','quick/home.js','quick/intro.woff2']){
    assert.ok(publicHome.includes(name)&&installed.includes(name),name);
  }
  const intro=readFileSync(new URL('../quick/intro.woff2', import.meta.url));
  assert.equal(intro.toString('ascii',0,4),'wOF2');
  assert.ok(intro.length<8192 && !publicHome.includes('quick/italic.woff2'),'Keep the full italic font off the homepage preload list');
  for(const name of ['academy-shell.html','quick/restore.js','quick/member.js']) assert.ok(installed.includes(name),name);
  for(const name of ['quick/session','quick/claim','quick/library','quick/live']) assert.ok(!installed.includes(name),name);
});
