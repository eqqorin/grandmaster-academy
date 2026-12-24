import assert from "node:assert/strict";
import {habits264,goalSettings264,mountHabits} from "../habits264.mjs";

process.env.TZ="America/Los_Angeles";
const at=(day,h=10)=>new Date(2026,2,day,h).getTime();
const now=at(12,20);
const check=(family,day,outcome="clean",skill="defend.mate")=>({
 family,skill,started:new Date(at(day)).toISOString(),resolved:new Date(at(day)+30000).toISOString(),
 correct:outcome==="clean",outcome
});
const history={
 games:[{id:"first",at:at(9)},{id:"repeat",first:at(8),at:at(10)}],
 weeks257:[{id:"repeat",at:at(8)},{id:"older",at:at(7)},{id:"too-early",at:at(-80)}],
 trials:[{id:"a",at:at(9),ok:true},{id:"b",at:at(11),ok:false},{id:"c",at:at(14),ok:true}]
};
const progress=habits264(history,{checks:[]},now);
assert.deepEqual(progress.days,[true,false,true,false,false,false,false]);
assert.equal(progress.total,2);
assert.equal(progress.best,2);
assert.equal(progress.today-progress.start,3);
assert.equal(habits264(null,null,now).best,0);
const checks=[check("dm1",8),check("dm2",9),check("dm3",12)];
const earned=habits264(history,{checks},now);
assert.equal(earned.defenseDays,3);
assert.equal(earned.across,"defend.mate");
assert.equal(earned.total,3);
assert.equal(earned.best,3);
const noisy=habits264({}, {checks:[
 check("dm1",8,"assisted"),check("dm1",9),check("dm2",9,"miss"),check("dm3",10,"expired"),
 check("dm3",20),{...check("dm3",10),hinted:true},check("fm1",11),
 check("missing",11),{...check("fm2",11,"clean","finish.mate"),started:null}
]},now);
assert.equal(noisy.defenseDays,0);
assert.equal(noisy.across,null);
assert.equal(noisy.total,2);
const sameDay=habits264({}, {checks:[check("dm1",9),check("dm2",9),check("dm3",9)]},now);
assert.equal(sameDay.defenseDays,1);
assert.equal(sameDay.across,null);
assert.equal(sameDay.total,1);
assert.equal(habits264({}, {checks:[check("fm1",8,"clean","finish.mate"),check("fm2",9,"clean","finish.mate")]},now).across,"finish.mate");
assert.deepEqual(goalSettings264({target:7,paused:"true"}),{target:3,paused:false});
for(const target of [2,3,5])assert.deepEqual(goalSettings264({target,paused:true}),{target,paused:true});

// A standalone DOM double verifies accessible controls and profile isolation.
const doc={createElement(tag){return {tag,ownerDocument:doc,attrs:{},children:[],classList:{add(){}},
 setAttribute(k,v){this.attrs[k]=v},append(child){this.children.push(child)},replaceChildren(){this.children=[]}}}};
const store=new Map();
globalThis.window={academyLocalProfile:"one"};
globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
const host=doc.createElement("div");
mountHabits(host,{checks});
const [bar,status,week]=host.children;
const select=bar.children[0].children[0],toggle=bar.children[1];
assert.equal(status.attrs.role,"status");
assert.equal(week.children.length,7);
assert.equal(week.children.filter(d=>d.attrs["aria-current"]==="date").length,1);
select.value="5";select.onchange();toggle.onclick();
assert.equal(select.disabled,true);
assert.match(status.textContent,/Goal paused/);
assert.deepEqual(JSON.parse(store.get("gm84:one:habits264")),{target:5,paused:true});
toggle.onclick();assert.equal(select.disabled,false);
window.academyLocalProfile="two";toggle.onclick();
assert.equal(store.size,1);
mountHabits(host,{checks:[]});
assert.equal(host.children[0].children[0].children[0].value,"3");
localStorage.setItem=()=>{throw Error("Storage full")};
host.children[0].children[1].onclick();
assert.match(host.children[1].textContent,/could not be saved/);
window.academyLocalProfile="guest";mountHabits(host,{checks:[]});assert.equal(host.children.length,0);
console.log("Passed local practice days, DST rollover, deduplication, evidence badges, goal controls and account isolation.");
