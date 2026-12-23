// Run with node --test tests/dashboard218.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=name=>readFileSync(new URL("../"+name, import.meta.url),"utf8");

test("staff UI is absent from the public shell and its preload list",()=>{
  const html=source("index.html");
  for(const value of ["adminPanel","admin115","ticketInbox","broadcast118","fair126\" class=","managePin112","Open tickets","Send announcement","Support inbox"]){
    assert.ok(!html.includes(value),value);
  }
  assert.doesNotMatch(html+source("sw.js"),/(dashboard218|discord-admin|admin116)\.js/);
  assert.match(html,/id="myTickets"/);
  assert.match(source("dashboard218.js"),/id="ticketInbox"/);
});

test("role denial, stale responses, revocation and re-entry",async()=>{
  // Exercise the production asynchronous gate with isolated RPC and DOM collaborators.
  const js=source("gallery.js");
  const gate=js.slice(js.indexOf("let adminTicket="),js.indexOf('window.addEventListener("visit",({detail})=>{',js.indexOf("let adminTicket=")));
  let member=false, response=null, imports=0, binds=0, connected=false;
  const node=()=>({append(){},replaceChildren(){},dispatchEvent(){}});
  const panel={...node(),get isConnected(){return connected}};
  const dashboard={panel,bind(){binds++},mount(){connected=true},remove(){connected=false}};
  const load=async()=>{imports++;return {createDashboard:()=>dashboard}};
  const run=Function("signedIn","rpc","load","el","node",`
    const tab="account",document={hidden:false},access=async()=>"test",
      bindFeatures=()=>{},setTimeout=()=>{},clearTimeout=()=>{};
    ${gate.replace('import("./dashboard218.js")','load()')}
    return {admin,clearAdmin};
  `)(()=>member,async()=>response,load,id=>id==="adminPanel"?panel:node(),node);
  await run.admin();
  member=true;
  for(response of [null,{}, {role:"member"}, {admin:true}])await run.admin();
  assert.equal(imports,0);
  let resolve;
  response=new Promise(done=>resolve=done);
  const pending=run.admin();
  await Promise.resolve();
  run.clearAdmin();
  const approved={role:"admin",results:{}};
  for(const key of ["online","members","playing","waiting","newAccounts","synced","accounts","profiles","saved"])approved[key]=1;
  for(const key of ["today","total","rated","draws","mates","timeouts"])approved.results[key]=1;
  resolve(approved);
  await pending;
  assert.equal(imports,0);
  response=approved;
  await run.admin();
  assert.equal(connected,true);
  response=null;
  await run.admin();
  assert.equal(connected,false);
  response=approved;
  await run.admin();
  assert.equal(connected,true);
  assert.equal(binds,1);
  run.clearAdmin();
  assert.equal(connected,false);
});
