// Run from the repository root with Playwright installed. All network calls stay local.
import {chromium} from "playwright";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const read=file=>readFileSync(file,"utf8");
const html=read("index.html");
assert.doesNotMatch(html,/id="(?:adminPanel|ticketInbox|admin115|betaAdmin100)"|admin116\.js|discord-admin\.js/);
assert.doesNotMatch(read("sw.js"),/staff[-.]|admin116\.js|beta115\.js|discord-admin\.js/);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try{
for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:850}});
  const errors=[],chunks=[];
  page.on("pageerror",error=>errors.push(error.stack));
  page.on("console",msg=>{if(msg.type()==="error")errors.push(msg.text())});
  const mocks={
    "assets/chess.mjs":"export class Chess{}",
    "account.js":"export const signedIn=()=>!!window.user,access=async()=>window.user;",
    "config.js":'export const project="https://test.invalid",publishable="test";',
    "online.js":'export async function request(op,{task}){if(task==="inbox")return {items:[{id:"abc12345",body:"Private request",created:0}]};throw Error(task)}'
  };
  await page.route("**/*",route=>{
    const file=new URL(route.request().url()).pathname.slice(1);
    if(!file)return route.fulfill({contentType:"text/html",body:html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<link\b[^>]*>/gi,"")});
    if(!file.endsWith(".js")&&!file.endsWith(".mjs"))return route.fulfill({status:204});
    if(/^(staff|admin116|beta115|discord-admin)/.test(file))chunks.push(file);
    return route.fulfill({contentType:"text/javascript",body:mocks[file]??read(file)});
  });
  await page.goto("https://test.invalid/");
  await page.evaluate(async()=>{
    window.fetch=async(url,options)=>{
      if(url.endsWith("academy_admin_summary")){
        window.checks++;
        if(window.delay)await new Promise(resolve=>window.release=resolve);
        if(window.result==="error")throw Error("Connection lost");
        return Response.json(window.result);
      }
      if(url.endsWith("academy_beta100"))return Response.json({state:"open",capacity:10,remaining:10,accepted:0,pending:0,entries:[]});
      return Response.json({});
    };
    window.checks=0;
    window.visit=detail=>dispatchEvent(new CustomEvent("visit",{detail}));
    await import("./beta-account100.js?v=123");
    await import("./gallery.js?v=123");
    document.querySelector("#account").classList.remove("hidden");
    document.querySelector("#sync").hidden=false;
    visit("account");
  });
  const absent=async()=>assert.equal(await page.locator("#adminPanel,#ticketInbox,#admin115,#betaAdmin100").count(),0);
  await absent();
  assert.equal(await page.evaluate(()=>window.checks),0);
  for(const role of [null,"member",true,"error"]){
    await page.evaluate(role=>{
      window.user=window.academyLocalProfile="member";
      window.result=role==="error"?role:role===null?null:{role};
      visit("account");
    },role);
    await page.waitForTimeout(50);
    await absent();
  }
  assert.equal(chunks.length,0);
  const data={role:"admin",online:1,members:1,playing:0,waiting:0,newAccounts:0,synced:0,accounts:1,profiles:1,saved:0,results:{today:0,total:0,rated:0,draws:0,mates:0,timeouts:0}};
  await page.evaluate(data=>{
    window.result=data;window.delay=true;visit("account");
  },data);
  await page.waitForFunction(()=>!!window.release);
  await page.evaluate(()=>{
    window.user=null;dispatchEvent(new Event("identityChanged"));window.delay=false;window.release();
  });
  await page.waitForTimeout(50);
  await absent();
  assert.equal(chunks.length,0);
  const login=async()=>{
    await page.evaluate(()=>{window.user=window.academyLocalProfile="staff";visit("account")});
    await page.waitForFunction(()=>document.querySelector("#adminStats")?.children.length,{},{timeout:3500})
      .catch(e=>{throw Error([e,...errors,chunks].join("\n"))});
  };
  await login();
  await page.evaluate(()=>{document.querySelector("#adminPanel").open=true;document.querySelector("#inboxTab116").click()});
  await page.waitForFunction(()=>document.querySelector("#ticketInbox")?.textContent.includes("Private request"));
  await page.evaluate(()=>{document.querySelector("#betaTab116").click();document.querySelector('[data-open115="beta"]').click()});
  assert.equal(await page.locator("#admin115[open]").count(),1);
  await page.waitForFunction(()=>document.querySelector("#betaAdmin100")?.textContent.includes("Refresh applications"));
  await page.evaluate(()=>{window.result=null;document.querySelector("#adminRefresh").click()});
  await page.waitForFunction(()=>!document.querySelector("#adminPanel"));
  await absent();
  await page.evaluate(data=>window.result=data,data);
  await login();
  await page.evaluate(()=>{window.user=window.academyLocalProfile="member";window.result=null;dispatchEvent(new Event("identityChanged"))});
  await absent();
  await page.evaluate(data=>window.result=data,data);
  await login();
  await page.evaluate(()=>visit("home"));
  await absent();
  assert.deepEqual(errors,[]);
  console.log(width,"passed");
  await page.close();
}
}finally{await browser.close()}
