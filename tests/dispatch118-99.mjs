import {test} from "node:test";
import assert from "node:assert/strict";
import {handle,prepare} from "../supabase/functions/academy-push/delivery.mjs";
const token="0ef66bb9-6171-4271-bcf1-4821f404f16b";
const request=()=>new Request("https://example.test/",{method:"POST",headers:{"x-academy-wake":token}});
const fake={
 generateVAPIDKeys:()=>({publicKey:"public",privateKey:"synthetic"}),
 generateRequestDetails:({endpoint},data,options)=>({endpoint,headers:{Authorization:"test"},body:data,options})
};
const item={id:token,attempt:1,device:token,endpoint:"https://web.push.apple.com/example",kind:"dm",ref:"Example",expires:Date.now()+120000};
test("Requests need a valid one-time wake, never return worker data",async()=>{
 let calls=0;
 const db=async(op,data)=>{calls++;assert.equal(op,"claim");assert.deepEqual(data,{token});return {denied:true}};
 assert.equal((await handle(new Request("https://example.test"),fake,db)).status,403);
 assert.equal(calls,0);
 assert.equal((await handle(request(),fake,db)).status,403);
 assert.equal(calls,1);
 const res=await handle(request(),fake,()=>{throw Error("private")});
 assert.equal(res.status,503);assert.equal(await res.text(),"");
});
test("Key initialization validates signing with no network traffic",async()=>{
 const calls=[];
 const db=async(op,data)=>{calls.push(op);return op==="claim"?{setup:true}:{}};
 const res=await handle(request(),fake,db,()=>assert.fail());
 assert.deepEqual(await res.json(),{ready:true});
 assert.deepEqual(calls,["claim","initialize"]);
});
test("Provider destinations, expiry, approved copy and routing references",()=>{
 for(const endpoint of ["http://web.push.apple.com/x","https://fcm.googleapis.com.evil.example/fcm/x",
   "https://fcm.googleapis.com@localhost/fcm/x","https://localhost/test","https://web.push.apple.com:8443/a"]){
   assert.throws(()=>prepare(fake,{},{...item,endpoint}));
 }
 for(const endpoint of ["https://fcm.googleapis.com/fcm/send/id","https://updates.push.services.mozilla.com/wpush/v2/s",
   "https://web.push.apple.com/ab","https://abc.notify.windows.com/w/?token=d%3D"])
   assert.equal(prepare(fake,{},{...item,endpoint}).endpoint,endpoint);
 assert.throws(()=>prepare(fake,{},{...item,expires:0}));
 for(const kind of ["application","test"])assert.throws(()=>prepare(fake,{},{...item,kind}));
 for(const kind of "search challenge match turn dm friend support founder youtube chest streak overtaken report registration ticket announcement".split(" ")){
   const details=prepare(fake,fake.generateVAPIDKeys(),{...item,kind,title:"Example title",body:"Custom content"});
   const payload=JSON.parse(details.body);
   assert.ok(payload.title&&payload.body);
   assert.equal(payload.body==="Custom content",kind==="announcement");
   assert.equal(payload.ref==="Example",["challenge","match","turn","dm"].includes(kind));
   assert.equal(details.body.includes("synthetic"),false);
   assert.equal(details.body.includes(item.endpoint),false);
   assert.ok(details.options.TTL>0&&details.options.TTL<=120);
 }
});
test("Bounded delivery, no redirect following, per-device status including retries and invalidation",async()=>{
 let sent=0,results;
 const items=[201,410,429,500,0].map((status,n)=>({...item,id:String(n),status,endpoint:item.endpoint+n}));
 const res=await handle(request(),fake,async(op,data)=>{
   if(op==="claim")return {items,...fake.generateVAPIDKeys()};
   if(op==="finish")results=data.results;
 },async(url,options)=>{
   assert.equal(options.redirect,"error");assert.equal(options.method,"POST");sent++;
   const {status}=items[Number(url.at(-1))];
   if(!status)throw Error();
   return new Response(null,{status});
 });
 assert.deepEqual(await res.json(),{processed:5});
 assert.equal(sent,5);
 assert.deepEqual(results,items.map(({id,attempt,status})=>({id,attempt,status})));
});
