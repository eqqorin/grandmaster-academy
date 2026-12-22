import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {masterGames,masterStudy} from './masters141.js';
import {normalizeChapter} from './studio-tree140.js';

assert.equal(masterGames.length,948);
assert.equal(new Set(masterGames.map(g=>g.title)).size,948);
assert.deepEqual([masterGames[0].year,masterGames.at(-1).year],[1886,2008]);
assert.equal(masterGames.filter(g=>g.guide).length,9);
const all=process.argv.includes('--all');
const games=all?masterGames:masterGames.filter(g=>g.guide||g.line.length===247||g.line.length===19);
let plies=0,stops=0;
const records=[];
for(const g of games){
  const doc=masterStudy(g);
  assert.equal(doc.folder,'Master games');
  assert.equal(doc.title,g.title);
  assert.equal(doc.chapters.length,1);
  const chapter=normalizeChapter(doc.chapters[0]);
  assert.deepEqual(chapter,doc.chapters[0]);
  const moves=[],questions=[];
  let p=chapter.root;
  assert.match(p.note,/prediction stops/);
  while(p.kids.length){
    assert.equal(p.kids.length,1);
    const c=p.kids[0];
    if(p.question){
      assert(c.note&&c.marks?.length>0);
      assert(!/undefined|NaN|null/.test(p.question+c.note));
      assert(moves.length-(questions.at(-1)??0)>=3);
      questions.push(moves.length);stops++;
    }
    if(g.guide?.[0]===moves.length+1){
      assert.equal(g.guide[1],c.san);
      assert.equal(p.question,g.guide[3]);
      assert(c.note.startsWith(g.guide[4]));
    }
    moves.push(c.san);plies++;p=c;
  }
  assert.equal(moves.length,g.line.length);
  assert.equal(questions.length,Math.min(8,Math.max(3,Math.ceil(moves.length/15))));
  assert(p.note.endsWith(g.result===1?'White won.':g.result===-1?'Black won.':'Draw.'));
  records.push(moves.join(' '));
}
if(all){
  assert.equal(plies,81102);
  // Independent fingerprint of the source score text in original game order,
  // after stripping move numbers and normalizing whitespace to single spaces.
  assert.equal(createHash('sha256').update(records.join('\n')).digest('hex'),
    'd375c668a1651e997338f109aa7ba3efd34581de9309d470f26d7262a7c05ab9');
}
console.log('Master replay verified', {games:games.length,plies,stops});

// Use the same tiny DOM strategy as the editor test. Exercise filtering and
// the real reader/quiz callbacks, including a copied chapter and PGN roundtrip.
import {findMasters,mountMasters} from './masters141.js';
import {mountStudio,exportPGN,parsePGN} from './studio140.js';
assert.equal(findMasters({q:'Fischer 1972'}).length,20);
assert.equal(findMasters({player:'Fischer',q:'Spassky',result:'1'})[0].round,'6');
assert.equal(findMasters({q:'grunfeld'}).length,findMasters({opening:'Grünfeld'}).length);
assert.equal(findMasters({q:'Nimzo',era:'early'}).every(g=>g.year<1948),true);
assert.equal(findMasters({q:'Sicilian 1985 B44'})[0].round,'16');
assert.equal(findMasters({order:'newest'})[0].year,2008);
assert.equal(findMasters({order:'oldest'})[0].year,1886);
assert.equal(findMasters({order:'shortest'})[0].line.length,19);
assert.equal(findMasters({order:'longest'})[0].line.length,247);

class El{
  attrs={};dataset={};children=[];classList={add:c=>this.className+=' '+c};
  constructor(tag){this.tag=tag}
  setAttribute(key,value){this.attrs[key]=value}
  append(...children){this.children.push(...children)}
  add(n){this.append(n)}
  replaceChildren(){this.children=[]}
  get all(){return [this,...this.children.flatMap(c=>c.all)]}
  querySelector(selector){return this.all.find(n=>n.className===selector.slice(1))}
}
globalThis.document={createElement:t=>new El(t),createElementNS:(_,t)=>new El(t)};
globalThis.window=globalThis;
globalThis.Option=class extends El{constructor(label,value){super('option');this.value=value;this.textContent=label}};
const host=new El('div'),reader=new El('div');
let copy,studio;
const view=(doc,practice)=>{studio=mountStudio(reader,doc,{readonly:true,promptOnly:true,practice})};
mountMasters(host,{view,create:doc=>copy=doc});
const press=(root,text)=>root.all.find(n=>n.tag==='button'&&n.textContent===text).onclick();
const input=host.all.find(n=>n.tag==='input');
const status=host.all.find(n=>n.attrs.role==='status');
assert.equal(status.textContent,'1–9 of 948 games');
press(host,'Next');assert.equal(status.textContent,'10–18 of 948 games');
press(host,'Previous');assert.equal(status.textContent,'1–9 of 948 games');
input.value='Fischer 1972';input.oninput();
assert.equal(status.textContent,'1–9 of 20 games');
press(host,'Replay');
assert.match(studio.position().chapter,/Fischer vs Spassky · 1972 · Round 6/);
press(reader,'Next →');assert.equal(studio.position().san,'c4');
press(host,'Predict moves');
assert.equal(studio.position().practicing,true);
assert.equal(reader.all.filter(n=>n.dataset.stSquare).length,64);
press(reader,'Show answer');assert(reader.all.some(n=>n.tag==='path'));
press(reader,'Next position');press(reader,'End practice');
press(host,'Make a copy');
assert.deepEqual(parsePGN(exportPGN(copy)),copy.chapters);
input.value='no such game';input.oninput();assert.match(status.textContent,/No games/);
assert(host.all.find(n=>n.textContent==='Surprise me').disabled);
press(host,'Reset filters');
assert.equal(status.textContent,'1–9 of 948 games');
console.log('Master archive search, navigation, replay, prediction, copy and PGN tests passed.');
