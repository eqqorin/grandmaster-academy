// Two separate browser contexts share a synthetic private game. Never contact
// a player, sign in, or write anything to the production backend.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
module.exports=async(browser,baseURL,width)=>{
  const origin=new URL(baseURL).origin;
  assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin));
  const html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8")+fs.readFileSync(path.join(__dirname,"../member220.html"),"utf8");
  const dialog=html.match(/<dialog id="custom119"[\s\S]*?<\/dialog>/)[0];
  const appearance='<div hidden><select id="pieceChoice"></select><div class="board" id="appearancePreview"></div>'+
    ["themeChoice","lightChoice","darkChoice","coordChoice","paletteChoice","appearanceReset","appearanceStatus"]
      .map(id=>'<input id="'+id+'">').join("")+'</div>'+
    '<script src="/pieces.js"></script><script src="/board-colors.js"></script><script src="/appearance.js"></script>';
  const styles=[...html.matchAll(/<style>[\s\S]*?<\/style\s*>|<link rel="stylesheet" href="[^"]+\.css[^"]*"[^>]*>/g)].map(x=>x[0]).join("");
  const {command119}=await import("../custom-rules119.mjs");
  const {Chess}=await import("../assets/chess.mjs");
  const id="973e3b33-b9f4-4a68-a84c-1ebcba5a9c69";
  let game;
  let releaseMove,rejectOnce=true;
  const pendingMove=new Promise(resolve=>{releaseMove=resolve});
  const errors=[],requests=[],contexts=[];
  function state(host){
    return {...game,opponent:host?"Blue":"Gold",host,side:host?"w":"b"};
  }
  async function player(host){
    const ctx=await browser.newContext({viewport:{width,height:width<600?844:900},serviceWorkers:"block",locale:"en-US",reducedMotion:"reduce"});
    contexts.push(ctx);
    const p=await ctx.newPage();
    p.setDefaultTimeout(6500);
    p.on("pageerror",e=>errors.push(e.message));
    await p.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url()),file=url.pathname;
      if(url.origin!==origin)return route.abort();
      const js=body=>route.fulfill({contentType:"text/javascript",body});
      if(file==="/fixture119")return route.fulfill({contentType:"text/html",body:'<!doctype html><html><head><meta charset="utf-8">'+styles+'</head>'+
       '<body class="member94" data-ui="dark" data-coords="on"><button data-custom119="matches">Custom match</button><button id="customNotice119" hidden></button>'+dialog+
       appearance+'<script type="module" src="/boot119.js"></script></body></html>'});
      if(file==="/boot119.js")return js('import "./custom119.js?v=123";window.dispatchEvent(new Event("academyReady"));');
      if(file==="/config.js")return js('export const project=location.origin,publishable="test";');
      if(file==="/account.js")return js('export const signedIn=()=>true,access=async()=>"synthetic";');
      if(file==="/gallery.js")return js('export async function rpc(name,data){return (await fetch("/mock119",{method:"POST",body:JSON.stringify({name,...data})})).json()}');
      if(file==="/mock119"){
        const {op,name}=req.postDataJSON();
        assert.equal(name,"academy_custom_read119");
        return route.fulfill({json:op==="list"?{friends:[host?"Blue":"Gold"],games:game?[state(host)]:[]}:state(host)});
      }
      if(file==="/functions/v1/academy-custom"){
        const input=req.postDataJSON();
        requests.push(input.op);
        if(input.op==="move"&&rejectOnce){
          rejectOnce=false;
          await pendingMove;
          return route.fulfill({json:{error:"network"}});
        }
        const json=await command119(Chess,async(op,args)=>{
          if(op==="read")return state(host);
          if(op==="invite")game={id,fen:args.fen,seconds:args.seconds,whiteMs:0,blackMs:0,moves:[],status:"pending",version:1};
          else{
            if(args.version!==game.version)return {error:"stale"};
            if(op==="accept")game.status="active";
            if(op==="move")game.moves.push(args.move);
            if(op==="resign")Object.assign(game,{status:"finished",reason:"Resignation",result:host?"0-1":"1-0"});
            game.version++;
          }
          return state(host);
        },input);
        return route.fulfill({json});
      }
      if(/\.(?:css|js|mjs|woff2|svg|webp|png)$/.test(file))return route.continue();
      return route.abort();
    });
    await p.goto(origin+"/fixture119");
    return p;
  }
  const status=(p,value)=>p.locator("#customStatus119").filter({hasText:value}).waitFor();
  const action=(p,name)=>p.getByRole("button",{name,exact:true}).click();
  const fit=async p=>assert.ok(await p.locator("#custom119").evaluate(x=>x.scrollWidth<=x.clientWidth+1));
  const square=(p,s)=>p.locator('#customBoard119 [data-square="'+s+'"]');
  try{
    const a=await player(true);
    await a.click("[data-custom119]");
    await a.locator("#customSetupBoard119 .sq").first().waitFor();
    // Measure DOM churn instead of using a machine-dependent timing threshold.
    const edits=await a.evaluate(async()=>{
      const board=document.getElementById("customSetupBoard119");
      const cells=[...board.children],initial=document.getElementById("fen119").value;
      const sq=s=>board.querySelector('[data-square="'+s+'"]');
      const tool=t=>document.querySelector('.tools119 [data-tool="'+t+'"]').click();
      const art=s=>sq(s).querySelector(".piece-custom use")?.getAttribute("href");
      const send=document.getElementById("send119");
      const mutations=new MutationObserver(()=>{});
      mutations.observe(board,{childList:true,subtree:true});
      document.querySelector('.palette119 [data-piece="Q"]').click();
      sq("d4").click();
      const placed=art("d4")==="#setupArt119-1"&&sq("d4").classList.contains("white");
      tool("move");sq("d4").click();sq("b5").click();
      const moved=!art("d4")&&art("b5")==="#setupArt119-1";
      tool("erase");sq("b5").click();sq("e1").click();
      const blocked=send.disabled&&!art("b5")&&!art("e1");
      tool("undo");
      const changes=mutations.takeRecords().length;
      mutations.disconnect();
      const restored=!send.disabled&&document.getElementById("fen119").value===initial;
      tool("flip");
      const flipped=board.firstElementChild===cells[63]&&art("e1")==="#setupArt119-0";
      tool("flip");
      await Promise.resolve();
      return {placed,moved,blocked,restored,flipped,changes,
        stable:cells.length===64&&cells.every((cell,i)=>cell===board.children[i]),
        count:board.querySelectorAll(".piece-custom").length};
    });
    assert.deepEqual(edits,{placed:true,moved:true,blocked:true,restored:true,flipped:true,changes:0,stable:true,count:32});
    await a.click('[data-preset="queen"]');
    await a.selectOption("#moveSide119","b");
    await fit(a);
    await a.click("#send119");
    await status(a,"Invitation sent");
    assert.ok(game.fen.includes("RNB1KBNR b "));
    const b=await player(false);
    await b.click("#customNotice119");
    await status(b,"Your invitation");
    assert.equal(await square(b,"d1").getAttribute("data-piece-signature"),"-");
    await fit(b);
    await action(b,"Accept");
    await status(b,"Your turn");
    await square(b,"e7").click();
    await square(b,"e5").click();
    await status(b,"Sending");
    assert.equal(await square(b,"e7").getAttribute("data-piece-signature"),"-");
    assert.equal(await square(b,"e5").getAttribute("data-piece-signature"),"bp");
    assert.deepEqual(game.moves,[]);
    releaseMove();
    await status(b,"Your turn");
    assert.equal(await square(b,"e7").getAttribute("data-piece-signature"),"bp");
    assert.equal(await square(b,"e5").getAttribute("data-piece-signature"),"-");
    await square(b,"e7").click();
    await square(b,"e5").click();
    await status(b,"Opponent");
    assert.deepEqual(game.moves,["e7e5"]);
    await a.reload();
    await a.click("#customNotice119");
    await status(a,"Your turn");
    await square(a,"e2").click();
    await square(a,"e4").click();
    await status(a,"Opponent");
    assert.deepEqual(game.moves,["e7e5","e2e4"]);
    a.once("dialog",d=>d.accept());
    await action(a,"Resign");
    await status(a,"Defeat");
    await b.evaluate(()=>window.dispatchEvent(new Event("online")));
    await status(b,"Victory");
    await action(b,"First");
    assert.equal(await square(b,"e7").getAttribute("data-piece-signature"),"bp");
    await action(b,"Last");
    await action(b,"Rematch");
    await b.locator("#send119").waitFor();
    assert.equal(await b.inputValue("#moveSide119"),"b");
    assert.equal(await b.inputValue("#friend119"),"Gold");
    assert.deepEqual(requests,["invite","accept","move","move","move","resign"]);
    assert.deepEqual(errors,[]);
    console.log("Private setup, invitation, Black first, reconnect, play and replay passed",width);
  }finally{releaseMove();await Promise.all(contexts.map(c=>c.close()))}
};
