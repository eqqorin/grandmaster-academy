import {chromium,webkit} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 try{
  for(const [width,height] of [[320,568],[430,932],[844,390],[1440,900]]){
   const page=await browser.newPage({viewport:{width,height}});
   page.setDefaultTimeout(4000);
   await page.setContent('<div id="boardPanel" style="max-width:600px"><div id="liveBoard"></div></div><input id="soundEnabled" type="checkbox"><select id="coordChoice"><option>on</option><option>off</option></select><button id="reconnect">Sync</button><button id="focusOnline84">Focus</button><select id="motion85"><option>Fast</option><option>Smooth</option></select>');
   await page.addStyleTag({path:"fit203.css"});
   await page.addScriptTag({content:readFileSync("match-header-mh.js","utf8").replace("export function","function")});
   await page.evaluate(()=>{
     window.h=mountHeader(document.getElementById("boardPanel"),id=>document.getElementById(id),()=>"Blitz",async()=>({win:18,draw:2,loss:-14}),v=>window.pre=v);
     window.g={id:"f669b127-3000-4000-b444-000000000000",rated:true,side:"b",seconds:180,inc:2};
     h.render(g);h.updateStatus({state:"recovering",text:"Syncing"});
   });
   assert.match(await page.locator(".mhOdds").textContent(),/W \+18D \+2L -14/);
   assert(await page.locator("#matchHeadMH").evaluate(b=>b.scrollWidth<=b.clientWidth));
   await page.getByLabel("Match settings",{exact:true}).click();
   await page.getByText("Premoves").click();
   assert.ok(await page.locator("[data-club-sync]").isVisible());
   await page.locator("[data-club-motion]").click();
   assert.equal(await page.locator("#motion85").inputValue(),"Smooth");
   assert.ok(await page.locator("[data-club-focus]").isVisible());
   assert.equal(await page.evaluate(()=>window.pre),false);
   await page.keyboard.press("Escape");
   await page.locator("#mhMenu").waitFor({state:"hidden"});
   await page.evaluate(()=>h.render({...g,result:"1-0",delta:14}));
   assert.equal(await page.locator(".mhOdds").textContent(),"-14 Elo");
   await page.evaluate(()=>h.render({...g,rated:false}));
   assert.equal(await page.locator(".mhOdds").textContent(),"");
   await page.close();
  }
 }finally{await browser.close()}
}
