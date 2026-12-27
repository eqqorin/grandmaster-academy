import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const scope='https://academy.test/';
for(const mode of ['open stalls','match stalls','hit','miss','storage error']){
  test('static login asset • '+mode,async()=>{
    let alarm,release,network=0,writes=0,respond,wait;
    const pending=new Promise(resolve=>release=resolve);
    const cache={match:async()=>mode==='match stalls'?pending:mode==='hit'?new Response('cached'):undefined,
      put:async()=>{writes++}};
    const events={};
    vm.runInNewContext(read('sw.js'),{
      self:{registration:{scope},addEventListener:(name,fn)=>events[name]=fn},
      importScripts(){},URL,Request,Response,AbortController,
      setTimeout(fn,ms){assert.equal(ms,1500);alarm=fn;return 5},
      clearTimeout(id){assert.equal(id,5);alarm=null},
      caches:{async open(){if(mode==='storage error')throw Error();return mode==='open stalls'?pending:cache}},
      fetch:async(req,options)=>{network++;assert.equal(options.credentials,'omit');return new Response('network')}
    });
    const request=new Request(scope+'account.js?v=220');
    for(const other of [new Request(scope+'private'),new Request(request,{headers:{authorization:'synthetic'}})])
      events.fetch({request:other,respondWith:()=>assert.fail('unexpected interception')});
    events.fetch({request,respondWith:p=>respond=p,waitUntil:p=>wait=p});
    await new Promise(resolve=>setImmediate(resolve));
    if(mode.endsWith('stalls'))alarm();
    assert.equal(await (await respond).text(),mode==='hit'?'cached':'network');
    await wait;
    release(mode==='open stalls'?cache:new Response('late'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(alarm,null);
    assert.equal(network,mode==='hit'?0:1);
    assert.equal(writes,mode==='miss'?1:0);
  });
}

const landing=read('landing86.js');
const snippet=landing.slice(landing.indexOf('    const installed=window.academySession108'),landing.indexOf('    root.replaceWith(panel)'));
for(const mode of ['update','timeout','ready','failed','callback','ordinary']){
  test('retry • '+mode,async()=>{
    let reloads=0,checks=0,alarm;
    const panel={isConnected:true,hidden:false},retry={};
    const context={panel,retry,message:{},window:{academySession108:{installed:mode!=='ordinary'}},
      navigator:{serviceWorker:{getRegistration:async()=>({update(){checks++;
        if(mode==='failed')throw Error();
        if(mode==='ready')panel.isConnected=false;
        if(mode==='timeout')return new Promise(()=>{});
      }})}},location:{reload(){reloads++},search:mode==='callback'?'?code=sample':''},
      document:{body:{classList:{contains:()=>true}}},
      setTimeout(fn,ms){assert.equal(ms,2000);alarm=fn;return 1},clearTimeout(){alarm=null}};
    vm.runInNewContext(snippet,context);
    const action=retry.onclick();
    if(mode==='timeout'){await new Promise(resolve=>setImmediate(resolve));alarm()}
    await action;
    assert.equal(reloads,mode==='ready'?0:1);
    assert.equal(checks,['callback','ordinary'].includes(mode)?0:1);
  });
}
