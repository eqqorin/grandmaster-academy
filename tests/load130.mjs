// Opt-in stress test. Node 22.15+ (tested on Node 24). Run: node tests/load130.mjs
// No remote target, secrets or deployment. The production move validator and chess.js
// run in a separate worker. HTTP and WebSockets use loopback. The match store, chat,
// authentication and push transport are fixtures, not Supabase or rendered browsers.
import assert from "node:assert/strict";
import {createServer,request,Agent} from "node:http";
import {isMainThread,parentPort,Worker,workerData} from "node:worker_threads";
import {once} from "node:events";
import {createHash,randomUUID} from "node:crypto";
import {setTimeout as wait} from "node:timers/promises";
import {Chess} from "../assets/chess.mjs";
import {command} from "../supabase/functions/academy-public/rules.js";

const host="127.0.0.1";
const line=["e2e4","e7e5","d1h5","b8c6","f1c4","g8f6","h5f7"];
const side=i=>i%2?"b":"w";
const round=n=>Math.round(n*10)/10;
function timing(values) {
  const a=[...values].sort((a,b)=>a-b);
  const q=p=>round(a[Math.ceil(p*a.length)-1]);
  return {n:a.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
}

async function service({players,key}) {
  const pairs=Array.from({length:players/2},(_,n)=>({
    id:randomUUID(),version:1,moves:[],white:"Test"+2*n,black:"Test"+(2*n+1),
    seconds:600,inc:0,rated:true,waiting:false,result:null,reason:null,
    stamp:new Date().toISOString(),white_ms:600000,black_ms:600000
  }));
  const listeners=new Map(),chat=new Map(),latencies=[];
  let peak=0,delivered=0;
  const entry=req=>{
    const i=Number(req.url.split("/").at(-1));
    assert.equal(req.socket.remoteAddress,host);
    assert.equal(req.url,"/"+key+"/"+i);
    assert.ok(Number.isInteger(i)&&i>=0&&i<players);
    return i;
  };
  const snapshot=i=>({...pairs[i>>1],moves:pairs[i>>1].moves.slice(),side:side(i)});
  // The test stream is server-to-client only, with one small text frame per update.
  function push(i) {
    const body=Buffer.from(JSON.stringify(snapshot(i)));
    assert.ok(body.length>125 && body.length<65536);
    const ws=listeners.get(i);
    assert.ok(ws?.writable);
    ws.write(Buffer.concat([Buffer.from([0x81,126,body.length>>8,body.length&255]),body]));
    delivered++;
  }
  async function dispatch(i,input) {
    const game=pairs[i>>1];
    if(input.op==="post") {
      assert.equal(input.id,game.id);
      assert.equal(input.text,"Good luck "+i);
      const msg={name:"Test"+i,text:input.text};
      chat.set(game.id,msg);
      return msg;
    }
    if(input.op==="chat") {
      assert.equal(input.id,game.id);
      return chat.get(game.id)||null;
    }
    assert.ok(input.op==="read"||input.op==="move");
    const rpc=async(actor,op,args)=>{
      assert.equal(actor,"u:"+i);
      assert.equal(args.id,game.id);
      if(op==="read")return snapshot(i);
      assert.equal(op,"move");
      assert.equal(args.version,game.version);
      assert.equal(i%2,game.moves.length%2);
      game.moves.push(args.move);
      game.version++;
      game.stamp=new Date().toISOString();
      if(args.outcome)Object.assign(game,{result:args.outcome,reason:args.reason});
      push(i);
      push(i^1);
      return snapshot(i);
    };
    const t=performance.now();
    const data=await command(Chess,rpc,"u:"+i,input);
    if(input.op==="move")latencies.push(performance.now()-t);
    return data;
  }
  const server=createServer(async(req,res)=>{
    try {
      assert.equal(req.method,"POST");
      const i=entry(req);
      let data="";
      for await(const chunk of req) {
        data+=chunk;
        assert.ok(data.length<1024);
      }
      const result=await dispatch(i,JSON.parse(data));
      res.writeHead(200,{"Content-Type":"application/json"});
      res.end(JSON.stringify(result));
    }catch(e){res.writeHead(400);res.end(e.message);}
  });
  server.keepAliveTimeout=30000;
  server.on("upgrade",(req,socket)=>{
    try {
      const i=entry(req);
      assert.ok(!listeners.has(i));
      const accept=createHash("sha1").update(req.headers["sec-websocket-key"]+
          "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
      socket.setNoDelay(true);
      socket.on("error",()=>socket.destroy());
      socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n"+
        "Connection: Upgrade\r\nSec-WebSocket-Accept: "+accept+"\r\n\r\n");
      listeners.set(i,socket);
      peak=Math.max(peak,listeners.size);
      socket.on("close",()=>listeners.delete(i));
      socket.on("data",()=>socket.end(Buffer.from([0x88,0])));
    }catch{socket.destroy();}
  });
  server.listen({host,port:0,backlog:2048});
  await once(server,"listening");
  parentPort.postMessage({port:server.address().port,ids:pairs.map(g=>g.id)});
  parentPort.once("message",()=>{
    const stats={peakSockets:peak,liveSockets:listeners.size,delivered,chatPairs:chat.size,
      checked:pairs.filter(g=>g.result==="1-0"&&g.reason==="Checkmate"&&g.moves.length===7).length,
      handlerMs:timing(latencies)};
    for(const socket of listeners.values())socket.destroy();
    server.closeAllConnections();
    server.close();
    parentPort.postMessage(stats);
  });
}

async function scenario(players,smoke) {
  const key=randomUUID(), agent=new Agent({keepAlive:true,maxSockets:players,maxFreeSockets:players});
  const worker=new Worker(new URL(import.meta.url),{workerData:{players,key}});
  const sockets=[],errors=[],metrics={read:[],move:[],chat:[],push:[]};
  const started=performance.now();
  try {
    const [{port,ids}]=await once(worker,"message");
    const seats=Array.from({length:players},(_,i)=>i);
    const state=seats.map(()=>({version:1}));
    const id=i=>ids[i>>1], path=i=>"/"+key+"/"+i;
    const post=(i,op,extras={})=>new Promise((resolve,reject)=>{
      const t=performance.now();
      const req=request({host,port,method:"POST",path:path(i),agent,headers:{"Content-Type":"application/json"}},res=>{
        let data="";
        res.on("data",chunk=>data+=chunk);
        res.on("error",reject);
        res.on("end",()=>{
          try {
            assert.equal(res.statusCode,200,data);
            metrics[op==="post"?"chat":op].push(performance.now()-t);
            resolve(JSON.parse(data));
          }catch(e){reject(e);}
        });
      });
      req.on("error",reject);
      req.setTimeout(15000,()=>req.destroy(Error("Loopback request timed out")));
      req.end(JSON.stringify({id:id(i),op,...extras}));
    });
    const check=(g,i,ply)=>{
      assert.equal(g.id,id(i));
      assert.equal(g.version,ply+1);
      assert.equal(g.side,side(i));
      assert.deepEqual(g.moves,line.slice(0,ply));
      assert.equal(g.result,ply===line.length?"1-0":null);
    };
    // Bring every participant online first. Then burst all reads at once.
    for(let start=0;start<players;start+=64){
      await Promise.all(seats.slice(start,start+64).map(async i=>{
        const ws=new WebSocket("ws://"+host+":"+port+path(i));
        sockets.push(ws);
        ws.addEventListener("error",()=>errors.push("WebSocket error on seat "+i));
        ws.onmessage=({data})=>{
          try {
            const g=JSON.parse(data),s=state[i];
            check(g,i,s.version);
            assert.ok(s.started);
            s.version++;
            metrics.push.push(performance.now()-s.started);
          }catch(e){errors.push(e.message);}
        };
        await once(ws,"open",{signal:AbortSignal.timeout(12000)});
      }));
    }
    const ready=performance.now();
    await Promise.all(seats.map(async i=>check(await post(i,"read"),i,0)));
    const burst=performance.now();
    const initial=timing(metrics.read);
    // Quiet opening position, healthy streams. Repeatable 0–10% jitter, with
    // subsequent probes after each response. This is a model of the UI policy.
    if(!smoke) {
      const until=performance.now()+13400;
      await Promise.all(seats.map(async i=>{
        const step=(i%2?5000:12000)*(1+(i*37%101)/1000);
        while(performance.now()+step<until) {
          await wait(step);
          check(await post(i,"read"),i,0);
        }
      }));
      await wait(Math.max(0,until-performance.now()));
    }
    const playing=performance.now();
    // Seven synchronized waves. No game may advance before both subscribers
    // have observed the exact previous ply. One chat exchange per pair.
    for(let ply=0;ply<line.length;ply++) {
      const actions=seats.filter(i=>i%2===ply%2).map(async i=>{
        assert.equal(state[i].version,ply+1);
        state[i].started=state[i^1].started=performance.now();
        check(await post(i,"move",{version:ply+1,move:line[ply]}),i,ply+1);
      });
      if(ply===2||ply===3)for(let i=0;i<players;i+=2) {
        const q=ply===2?post(i,"post",{text:"Good luck "+i}):post(i+1,"chat");
        actions.push(q.then(m=>assert.deepEqual(m,{name:"Test"+i,text:"Good luck "+i})));
      }
      await Promise.all(actions);
      const limit=performance.now()+5000;
      while(state.some(s=>s.version!==ply+2)) {
        if(errors.length)throw Error(errors[0]);
        assert.ok(performance.now()<limit,"Missed push");
        await wait(2);
      }
    }
    const ended=performance.now();
    await Promise.all(seats.map(async i=>check(await post(i,"read"),i,line.length)));
    assert.deepEqual(errors,[]);
    const stats=once(worker,"message");
    worker.postMessage("finish");
    const [result]=await stats;
    assert.equal(result.peakSockets,players);
    assert.equal(result.liveSockets,players);
    assert.equal(result.checked,players/2);
    assert.equal(result.chatPairs,players/2);
    assert.equal(result.delivered,players*line.length);
    assert.equal(metrics.push.length,result.delivered);
    assert.equal(metrics.move.length,players/2*line.length);
    assert.equal(metrics.chat.length,players);
    console.log(JSON.stringify({players,pairs:players/2,initMs:round(ready-started),
      initialBurstMs:round(burst-ready),initialReadMs:initial,
      idleMs:round(playing-burst),idleReads:metrics.read.length-players*2,
      waveMs:round(ended-playing),movesPerSec:round(metrics.move.length*1000/(ended-playing)),
      moveAckMs:timing(metrics.move),sendToPushMs:timing(metrics.push),chatMs:timing(metrics.chat),
      ...result,errors:0}));
  } finally {
    agent.destroy();
    for(const ws of sockets)ws.close();
    await worker.terminate();
  }
}
if(isMainThread){
  const smoke=process.argv.includes("--smoke");
  for(const players of smoke?[10]:[100,500,1000])await scenario(players,smoke);
}else await service(workerData);
