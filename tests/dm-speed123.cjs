// Local, isolated DM composer. Hold a response and lose an acknowledgement
// after the mock has committed the message. No accounts or external requests.
const assert=require("node:assert/strict");
module.exports=async function dmSpeed123(browser,baseURL,width){
  const origin=new URL(baseURL).origin;
  assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const ctx=await browser.newContext({viewport:{width,height:width<600?560:800},hasTouch:width<600,serviceWorkers:"block"});
  const errors=[],calls=[],items=[];
  let release,interrupt,reads=0;
  const waiting=new Promise(r=>release=r);
  const delayedFailure=new Promise(r=>interrupt=r);
  try{
    await ctx.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url()),file=url.pathname;
      if(url.origin!==origin)return route.abort();
      const js=body=>route.fulfill({contentType:"text/javascript",body});
      if(file==="/fixture123")return route.fulfill({contentType:"text/html",body:
        '<!DOCTYPE html><meta charset="utf-8"><link rel="stylesheet" href="/messages112.css"><body><script type="module" src="/boot123.js"></script>'});
      if(file==="/boot123.js")return js('import {messages112} from "./messages112.js";messages112("TestKnight")');
      if(file==="/account.js")return js('export const signedIn=()=>true');
      if(file==="/gallery.js")return js('export async function rpc(n,args){return (await fetch("/mock123",{method:"POST",body:JSON.stringify(args)})).json()}');
      if(file==="/player113.js")return js('export const avatar113=()=>document.createElement("span"),profile113=()=>{},spectate113=()=>{}');
      if(file==="/online.js")return js('export const request=()=>{}');
      if(file==="/share112.js")return js('export const pickShare112=()=>{},shareCard112=()=>{}');
      if(file==="/positions113.js")return js('export const pickPosition113=()=>{},positionCard113=()=>{}');
      if(file==="/duel113.js")return js('export const createDuel113=()=>{},duelCard113=()=>{}');
      if(file==="/challenge112.js")return js('export const challenge112=()=>{}');
      if(file==="/mock123"){
        const {op,payload}=req.postDataJSON();
        if(op==="thread")reads++;
        if(op==="typing"){
          assert.deepEqual(Object.keys(payload).sort(),["active","handle"]);
          return route.fulfill({json:{ok:true}});
        }
        if(op==="dm"){
          calls.push(payload);
          if(calls.length===1)await waiting;
          if(calls.length===5)return route.fulfill({json:{error:"slow"}});
          if(calls.length===7){await delayedFailure;return route.abort()}
          if(!items.some(i=>i.id===payload.nonce))items.push({id:payload.nonce,mine:true,
            kind:"text",body:payload.body,sent:new Date().toISOString(),read:false});
          if(calls.length===3)return route.abort();
        }
        return route.fulfill({json:{items,status:"online",unread:0}});
      }
      if(["/messages112.css","/messages112.js","/social113.js"].includes(file))return route.continue();
      return route.abort();
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(5500);
    p.on("pageerror",err=>errors.push(err.message));
    await p.goto(origin+"/fixture123");
    const input=p.locator("#dmBody112"),send=p.locator("#dmSend112");
    const tap=()=>width<600?send.tap():send.click();
    const pending=p.locator(".mailStamp112").filter({hasText:"Sending"});
    await input.fill("First");
    await tap();
    await pending.waitFor();
    assert.equal(await input.inputValue(),"");
    assert.equal(await input.evaluate(x=>!x.readOnly&&x===document.activeElement),true);
    assert.equal(await p.locator(".mailReceipt113").count(),0);
    await input.fill("Second");
    await input.press("Enter");
    assert.equal(await send.isDisabled(),true);
    release();
    await p.locator(".mailReceipt113").nth(1).waitFor();
    assert.deepEqual(items.map(m=>m.body),["First","Second"]);
    await input.fill("Third");
    await tap();
    const retry=p.getByRole("button",{name:"Retry",exact:true});
    await retry.waitFor();
    assert.equal(await input.inputValue(),"Third");
    await input.fill("A newer draft");
    await retry.click();
    await p.locator(".mailReceipt113").nth(2).waitFor();
    assert.equal(await input.inputValue(),"A newer draft");
    assert.equal(calls[2].nonce,calls[3].nonce);
    assert.equal(items.length,3);
    await tap();
    await retry.waitFor();
    assert.equal(await input.inputValue(),"A newer draft");
    assert.match(await p.locator(".mailStatus112").innerText(),/Too many requests/);
    await tap();
    await p.locator(".mailReceipt113").nth(3).waitFor();
    assert.equal(calls[4].nonce,calls[5].nonce);
    const count=reads;
    await p.waitForResponse(res=>res.url().endsWith("/mock123")&&res.request().postDataJSON().op==="thread",{timeout:2700});
    assert.equal(reads,count+1);
    await input.fill("Unconfirmed");
    await tap();
    await pending.waitFor();
    await input.fill("Do not replace this");
    interrupt();
    await retry.waitFor();
    assert.equal(await input.inputValue(),"Do not replace this");
    assert.match(await p.locator(".mailStatus112").innerText(),/Unconfirmed/);
    await retry.click();
    await p.locator(".mailReceipt113").nth(4).waitFor();
    assert.equal(calls[6].nonce,calls[7].nonce);
    assert.equal(await input.inputValue(),"Do not replace this");
    assert.deepEqual(errors,[]);
    console.log("DM pending, focus, consecutive sends, lost acknowledgement and retry passed",width);
  }finally{release();interrupt();await ctx.close()}
};
