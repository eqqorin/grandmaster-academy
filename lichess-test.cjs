// Run with Node and Playwright from the repository root. All requests intercepted.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
(async()=>{
 const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
 try {
 for (const black of [false,true]) {
 const page=await browser.newPage(black?{viewport:{width:390,height:844},hasTouch:true}:{});
 page.setDefaultTimeout(3500);
 const errors=[];
 page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
 await page.addInitScript(black=>{
 if(location.origin!=="https://test.invalid")return;
 const id="11111111-2222-3333-4444-555555555555";
 sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({user:{id},access_token:"fixture",refresh_token:"fixture"}));
 if (black) sessionStorage.setItem("gm-lichess:"+id+":token","fixture");
 const original=window.fetch;
 window.calls=[];
 window.fetch=async (url,options)=>{
 if(!url.startsWith("https://lichess.org/api/"))return original(url,options);
 const name=url.slice(24);
 window.calls.push([name,String(options.body)]);
 if(name==="token")return Response.json({access_token:"fixture"});
 if(name==="account")return Response.json({id:"me",username:"Me"});
 if(name==="account/playing")return Response.json({nowPlaying:[]});
 if(name==="stream/event"||name==="board/seek"||name.startsWith("board/game/stream/")){
 return new Response(new ReadableStream({start(c){
 window[name]=v=>c.enqueue(new TextEncoder().encode(JSON.stringify(v)+"\n"));
 options.signal.addEventListener("abort",()=>c.close());
 }}));
 }
 return Response.json({ok:true});
 };
 },black);
 await page.route("**/*",r=>{
 const url=new URL(r.request().url());
 if(url.hostname==="lichess.org" && url.pathname==="/oauth"){
 assert.equal(url.searchParams.get("scope"),"board:play");
 assert.equal(url.searchParams.get("code_challenge_method"),"S256");
 return r.fulfill({contentType:"text/html",body:"<script>location.replace("+JSON.stringify(url.searchParams.get("redirect_uri")+"?code=fixture&state="+url.searchParams.get("state"))+")</script>"});
 }
 if(url.origin!=="https://test.invalid"||!fs.existsSync("."+url.pathname))return r.abort();
 return r.fulfill({path:"."+url.pathname});
 });
 await page.goto("https://test.invalid/lichess.html");
 if (!black) {
 await page.click("#connect");
 await page.waitForSelector("#seek");
 assert.equal(page.url(),"https://test.invalid/lichess.html");
 assert(await page.evaluate(()=>window.calls[0][1].includes("code_verifier=")));
 }
 for (const pace of ["10+0","10+5","15+10","30+0"]) assert.equal(await page.locator("#pace option").filter({hasText:pace}).count(),1);
 await page.selectOption("#pace",black?"15+10":"10+0");
 await page.click("#seek");
 await page.waitForFunction(()=>window["board/seek"]);
 assert.equal(await page.evaluate(()=>window.calls.at(-1)[1]),"time="+(black?"15&increment=10":"10&increment=0")+"&rated=false&variant=standard&color=random");
 await page.evaluate(()=>window["stream/event"]({type:"gameStart",game:{source:"lobby",speed:"rapid",gameId:"test1234",variant:{key:"standard"},rated:false}}));
 const st={type:"gameState",moves:black?"e2e4":"",status:"started",wtime:600000,btime:600000};
 const me={name:"Me",id:"me"},them={name:"Other",id:"them"};
 await page.evaluate(msg=>window["board/game/stream/test1234"](msg),{type:"gameFull",id:"test1234",speed:"rapid",initialFen:"startpos",variant:{key:"standard"},rated:false,white:black?them:me,black:black?me:them,state:st});
 await page.waitForSelector("cg-board");
 const box=await page.locator("cg-board").boundingBox();
 assert(box.width>300 && box.width===box.height);
 for(const y of [6,4]){
 const x=box.x+box.width*(black?3.5:4.5)/8,py=box.y+box.height*(y+.5)/8;
 if(black) await page.touchscreen.tap(x,py);else await page.mouse.click(x,py);
 }
 await page.waitForFunction(()=>window.calls.some(([n])=>n.includes("/move/")));
 assert.equal((await page.evaluate(()=>window.calls.at(-1)[0])),"board/game/test1234/move/"+(black?"e7e5":"e2e4"));
 assert(await page.isHidden("#review"));
 await page.reload();
 await page.waitForFunction(()=>window["board/game/stream/test1234"]);
 await page.evaluate(msg=>window["board/game/stream/test1234"](msg),{type:"gameFull",id:"test1234",speed:"rapid",initialFen:"startpos",variant:{key:"standard"},rated:false,white:black?them:me,black:black?me:them,state:st});
 await page.waitForSelector("cg-board");
 await page.evaluate(s=>window["board/game/stream/test1234"](s),{...st,moves:"e2e4 e7e5",status:"resign",winner:"white"});
 await page.waitForSelector("#review");
 assert.deepEqual(errors,[]);
 assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
 await page.route("**/academy-shell.html*",r=>r.fulfill({contentType:"text/html",body:"<p>Review fixture</p>"}));
 await page.click("#review");
 await page.waitForURL("**/academy-shell.html#lichess-review");
 const saved=await page.evaluate(()=>JSON.parse(sessionStorage.getItem(Object.keys(sessionStorage).find(k=>k.startsWith("gm-lichess-review:")))));
 assert.equal(saved.side,black?"b":"w");
 assert(saved.pgn.includes("1. e4 e5 1-0"));
 console.log(black?"Black touch passed":"White desktop passed");
 await page.close();
 }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
