import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {normalizeChapter,exportPGN,parsePGN} from '../studio-tree140.js';
import {courses} from '../courses.js?v=83';
import {master} from '../progress141.js';
import {bank} from '../curriculum-bank142.js';
import {lessonList,studyList,studyDoc,lessonDoc,startLesson,recommendLesson,lessonReviews,nextReviewSchedule,mountLessonReview,mountAcademyStudies,mountCurriculum} from '../curriculum142.js';

test('112 multi-chapter guides, 224 distinct interactive lessons and 276 total course lessons',()=>{
  assert.equal(lessonList.length,224);
  assert.equal(studyList.length,112);
  assert.equal(courses.length+master.length+lessonList.length,276);
  assert.equal(new Set(studyList.map(t=>t.focus)).size,18);
  const items=[...studyList,...lessonList];
  assert.equal(new Set(items.map(t=>t.id)).size,items.length);
  assert.equal(new Set(items.map(t=>t.title)).size,items.length);
  assert.equal(new Set(lessonList.map(t=>t.level)).size,4);
  assert.ok(items.every(t=>t.goal.length>30&&t.title.length<120));
  for(const s of studyList)assert.equal(lessonList.filter(t=>t.studyId===s.id).length,2);
  const ids=Object.values(bank).flatMap(v=>v.flatMap(group=>group[1].map(row=>row[0])));
  assert.equal(new Set(ids).size,714);
  assert.equal(ids.filter(id=>master.some(m=>id===m[0])).length,0);
});
test('each of the 714 curated positions fits its first move or depth hint and level sequence',()=>{
  for(const groups of Object.values(bank))for(const [tag,rows] of groups){
    assert.equal(rows.length,7);
    for(const set of [rows.slice(0,3),rows.slice(3)]) {
      assert.ok(set.every((row,i)=>i===0||set[i-1][3]<=row[3]));
    }
    for(const [id,fen,line] of rows){
      const moves=line.split(' '),depth=(moves.length+1)/2;
      const first=new Chess(fen).move(moves[0]);
      if(tag==='short')assert.equal(depth,2,id);
      else if(tag==='long'||tag==='longer')assert.ok(depth>=(tag==='long'?4:5),id);
      else if(tag[0]==='x')assert.equal(first.captured,tag[1],id);
      else assert.equal(first.piece,tag,id);
    }
  }
});
test('every position is distinct, every move is legal, every question has feedback and arrows',()=>{
  const roots=new Set();
  let plies=0,questions=0,alternates=0;
  for(const unit of [...studyList,...lessonList]){
    const study=unit.part==null;
    const doc=study?studyDoc(unit.id):lessonDoc(unit.id);
    assert.equal(doc.chapters.length,study?3:2);
    assert.equal(doc.folder,study?'Academy studies':'Academy lessons');
    assert.ok(JSON.stringify(doc).length<1000000);
    for(const c of doc.chapters){
      assert.deepEqual(c,normalizeChapter(c));
      const root=c.fen.split(' ').slice(0,4).join(' ');
      assert.ok(!roots.has(root),unit.id+' duplicate '+root);
      roots.add(root);
      const g=new Chess(c.fen),start=g.turn();
      assert.ok(c.root.note&&c.root.question);
      for(let node=c.root;node.kids.length;){
        if(node.kids[0].san.endsWith('#')){
          assert.deepEqual(node.kids.map(k=>k.san).sort(),g.moves().filter(s=>s.endsWith('#')).sort());
          for(const variation of node.kids.slice(1)){
            const m=g.move(variation.san);
            assert.equal(g.isCheckmate(),true);
            assert.equal(variation.kids.length,0);
            assert.equal(variation.marks[0],'G'+m.from+m.to);
            assert.match(variation.note,/no legal escape/);
            assert.match(node.question,/Any checkmate counts/);
            g.undo();alternates++;
          }
        }else assert.equal(node.kids.length,1);
        assert.equal(!!node.question,g.turn()===start);
        if(node.question){assert.ok(node.question.length<300);questions++}
        assert.equal(g.isGameOver(),false);
        node=node.kids[0];
        const move=g.move(node.san);
        assert.equal(move.san,node.san);
        assert.ok(node.note?.length>8);
        assert.doesNotMatch(node.note,/undefined|null|NaN/);
        assert.equal(node.marks[0],'G'+move.from+move.to);
        plies++;
      }
      assert.notEqual(g.turn(),start);
      if(unit.focus.startsWith('mateIn'))assert.equal(g.isCheckmate(),true);
    }
  }
  assert.equal(roots.size,784);
  assert.equal(alternates,14);
  console.log({plies,alternates,questions,positions:roots.size});
});
test('opening and tactical guide PGN round trip preserves notes, arrows and all moves',()=>{
  for(const id of ['opening-1','opening-7','opening-8','opening-9','opening-10','fork-2','pawnEndgame-6','mateIn3-2']){
    const doc=studyDoc(id);
    const read=parsePGN(exportPGN(doc));
    assert.deepEqual(read.map(c=>c.root),doc.chapters.map(c=>c.root));
    assert.deepEqual(read.map(c=>c.fen),doc.chapters.map(c=>c.fen));
  }
});

test('every alternate mate earns full lesson credit including promotion, disambiguation and later moves',()=>{
  globalThis.window=globalThis;
  globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
  const used=[];
  for(const id of ['mateIn1-2-b','mateIn1-3-a','mateIn1-5-b','mateIn2-1-a','mateIn2-2-a','mateIn2-4-b','mateIn3-1-a','mateIn3-2-a','mateIn3-5-a']){
    startLesson(id,(doc,answer)=>{
      let msg;
      for(const [chapterIndex,c] of doc.chapters.entries()){
        const g=new Chess(c.fen);
        for(let node=c.root;node.kids.length;){
          const next=node.kids.at(-1);
          if(node.question){
            const event={chapterIndex,fen:g.fen(),san:next.san,success:true};
            if(node.kids.length>1){
              used.push(next.san);
              assert.equal(answer({...event,san:next.san.replace('#','+')}),undefined);
            }
            msg=answer(event);
          }
          g.move(next.san);
          node=next;
        }
      }
      assert.match(msg,/Lesson passed/);
    });
  }
  assert.deepEqual(used,['Qxe1#','Nc5#','exf1=R#','Qf1#','Rh8#','Ne7#','Rfxf1#','Rbxb1#','Rxf8#','Qf4#']);
});
test('clean pass requires every prompt in both chapters, prevents duplicate and out-of-order credit',async t=>{
  let today=21000;
  t.mock.method(Date,'now',()=>today*86400000+49000);
  const records=new Map();
  globalThis.window=globalThis;
  globalThis.localStorage={getItem:k=>records.get(k)||null,setItem:(k,v)=>records.set(k,v)};
  const training=await import('../training.js?v=123');
  function run(wrong){
    const id='opening-1-a';
    const previous=training.curriculumProgress142()[id]?.[1]||0;
    let count=0;
    startLesson(id,(doc,answer)=>{
      const events=[];
      for(const [chapterIndex,c] of doc.chapters.entries()){
        const g=new Chess(c.fen);
        for(let node=c.root;node.kids.length;node=node.kids[0]){
          const san=node.kids[0].san;
          if(node.question)events.push({chapterIndex,san,fen:g.fen(),success:!wrong||chapterIndex===1});
          g.move(san);
        }
      }
      assert.deepEqual(events.map(a=>a.san),['c3','d4','cxd4','Bd2']);
      assert.equal(answer(events.at(-1)),undefined);
      assert.equal(answer({...events[0],san:'wrong'}),undefined);
      for(const a of events){
        count++;
        const msg=answer(a);
        assert.equal(answer(a),undefined);
        if(count<4)assert.equal(training.curriculumProgress142()[id]?.[1]||0,previous);
        else assert.match(msg,wrong?/again/:/Lesson passed/);
      }
    });
    assert.equal(count,4);
    const [day,attempts,correct,total,clean,lastPass]=training.curriculumProgress142()[id];
    assert.equal(day,today);
    assert.equal(attempts,previous+1);
    assert.equal(correct,wrong?2:4);
    assert.equal(total,4);
    return [clean,lastPass];
  }
  assert.deepEqual(run(true),[0,null]);
  today++;assert.deepEqual(run(false),[1,21001]);
  today++;assert.deepEqual(run(true),[1,21001]);
  today+=7;assert.deepEqual(run(false),[1,21009]);
  globalThis.inMatch=true;
  startLesson('opening-1-a',()=>assert.fail('active match'));
  globalThis.inMatch=false;
  assert.equal(recommendLesson('opening',600).focus,'opening');
  assert.notEqual(recommendLesson('opening',600).id,'opening-1-a');
  assert.equal(recommendLesson('fork',1300).focus,'fork');
  assert.equal(recommendLesson('mates',700).focus,'mateIn1');
  assert.equal(recommendLesson('defense',1350).focus,'defensiveMove');
  assert.equal(recommendLesson('hanging',980).focus,'hangingPiece');
});

test('first prompts teach the motif, fresh boards withhold the hint and explanations trace lines',()=>{
  for(const id of ['pin-1-a','skewer-1-a','discoveredAttack-1-a']){
    const [guided,independent]=lessonDoc(id).chapters;
    assert.match(guided.root.question,/Examine moves/);
    assert.doesNotMatch(independent.root.question,/Examine moves/);
    const node=guided.root.kids[0];
    assert.match(node.note,/stands between|opens the/);
    assert.ok(node.marks.some(m=>m.startsWith('B')));
  }
});

test('library navigation, search, reset, saving and replay work without an account or network',()=>{
  class El{
    constructor(tag){this.tag=tag;this.children=[]}
    append(...kids){this.children.push(...kids)}
    add(child){this.append(child)}
    replaceChildren(){this.children=[]}
    setAttribute(k,v){this[k]=v}
    get all(){return [this,...this.children.flatMap(k=>k.all)]}
    get cards(){return this.all.filter(e=>e.className==='unit142')}
    button(name){return this.all.find(e=>e.tag==='button'&&e.textContent===name)}
    field(name){return this.all.find(e=>e['aria-label']===name)}
    fill(value){this.value=value;(this.oninput||this.onchange)()}
  }
  globalThis.document={createElement:tag=>new El(tag)};
  globalThis.Option=class extends El{constructor(label,value){super('option');this.value=value;this.textContent=label}};
  const host=new El('div');
  let saved,viewed,trained,browse=0;
  const api={create:doc=>saved=doc,view:doc=>viewed=doc,train:doc=>trained=doc};
  const banner=mountAcademyStudies(host,{...api,compact:true,browse:()=>browse++});
  banner.button('Browse guides').onclick();assert.equal(browse,1);
  const shelf=mountAcademyStudies(host,api);
  assert.equal(shelf.cards.length,6);
  assert.equal(shelf.cards[0].all.filter(e=>e.className?.includes('square140')).length,64);
  assert.equal(shelf.button('Previous').disabled,true);
  shelf.button('Next').onclick();assert.equal(shelf.button('Previous').disabled,false);
  shelf.field('Search Academy studies').fill('Italian');
  assert.equal(shelf.cards.length,1);
  shelf.button('Open guide').onclick();
  assert.equal(viewed.title,'Italian Game');
  assert.equal(viewed.chapters.length,3);
  shelf.button('Quiz me').onclick();
  assert.deepEqual(trained,viewed);
  shelf.field('Filter studies by topic').fill('mateIn1');
  assert.equal(shelf.cards.length,0);
  shelf.button('Clear filters').onclick();
  assert.equal(shelf.cards.length,6);
  const course=mountCurriculum(host,api);
  assert.equal(host.children.length,1);
  course.field('Filter lessons by level').fill('Master');
  assert.equal(course.cards.length,6);
  course.field('Search Academy lessons').fill('French');
  assert.equal(course.cards.length,0);
  course.button('Clear filters').onclick();
  course.field('Search Academy lessons').fill('French');
  assert.equal(course.cards.length,2);
  course.button('Save guide').onclick();
  assert.equal(saved.title,'French Defense');
  course.button('Start lesson').onclick();
  assert.equal(trained.title,'Support the advance');
  assert.equal(trained.chapters.length,2);
  const back=mountCurriculum(host,api);
  assert.equal(back.field('Search Academy lessons').value,'French');
  back.field('Lesson status').fill('passed');
  assert.equal(back.cards.length,0);
  back.button('Clear filters').onclick();
});

test('recall uses latest results, preserves historical passes, and orders misses before overdue clean lessons',()=>{
  const day=22000,records={
    'opening-1-a':[day-10,3,4,4,1,day-10],
    'opening-1-b':[day,2,1,3,1,day-4],
    'fork-1-a':[day-6,1,3,3,1,day-6],
    'mateIn1-1-a':[day-7,1,1,1,1,day-7],
    'fork-2-a':[day,4,8,2,1,day],
    'unknown':[day,1,0,1,0,null]
  };
  const rows=lessonReviews(records,day);
  assert.deepEqual(rows.map(r=>r.lesson.id),['opening-1-b','opening-1-a','mateIn1-1-a','fork-1-a']);
  assert.deepEqual(rows.map(r=>[r.retry,r.ready,r.due]),[[true,true,day],[false,true,day-3],[false,true,day],[false,false,day+1]]);
  assert.equal(records['opening-1-b'][4],1);
  assert.deepEqual(lessonReviews({},day),[]);
  assert.equal(lessonReviews({'opening-1-a':[day+30,1,4,4,1,day]},day)[0].due,day+7);
});

test('recall hides leading hints, accepts the original legal answers, saves scores and guards identity changes',async t=>{
  const day=22001;
  t.mock.method(Date,'now',()=>day*86400000+100);
  globalThis.window=globalThis;globalThis.inMatch=false;
  const saved=new Map();
  globalThis.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
  globalThis.academyLocalProfile='recall-fixture';
  const training=await import('../training.js?v=123');
  const id='opening-1-a';
  const original=lessonDoc(id);
  function run(complete){
    startLesson(id,(doc,answer)=>{
      const events=[];
      for(const [chapterIndex,c] of doc.chapters.entries()){
        assert.equal(c.root.note,undefined);
        assert.match(c.root.question,/Recall the continuation/);
        const g=new Chess(c.fen);
        for(let node=c.root;node.kids.length;node=node.kids[0]){
          const san=node.kids[0].san;
          if(node.question)events.push({chapterIndex,fen:g.fen(),san,success:true});
          g.move(san);assert.ok(node.kids[0].note);
        }
      }
      assert.equal(doc.chapters[0].fen,original.chapters[0].fen);
      if(!complete){
        globalThis.academyLocalProfile='another-fixture';
        events.forEach(e=>assert.equal(answer(e),undefined));
        globalThis.academyLocalProfile='recall-fixture';return;
      }
      let result;for(const e of events)result=answer(e);
      assert.match(result,/Lesson passed/);
    },{recall:true});
  }
  run(false);assert.equal(training.curriculumProgress142()[id],undefined);
  run(true);
  const data=training.curriculumProgress142();
  assert.deepEqual(data[id].slice(2),[4,4,1,day,0,day+1]);
  assert.equal(lessonReviews(data,day)[0].ready,false);
  assert.equal(lessonReviews(data,day+1)[0].ready,true);
  delete globalThis.academyLocalProfile;
});

test('spaced review advances only on a due no-hint pass, caps at 60 days, and resets after mistakes',()=>{
  const day=22010;
  assert.deepEqual(nextReviewSchedule(undefined,day,true,false),{stage:0,due:day+1});
  const first=[day,1,4,4,1,day,0,day+1];
  assert.deepEqual(nextReviewSchedule(first,day,true,true),{stage:0,due:day+1});
  assert.deepEqual(nextReviewSchedule(first,day+1,true,false),{stage:0,due:day+1});
  assert.deepEqual(nextReviewSchedule(first,day+1,true,true),{stage:1,due:day+4});
  assert.deepEqual(nextReviewSchedule(first,day+1,false,true),{stage:0,due:day+1});
  const missed=[day+1,2,3,4,1,day,0,day+1];
  assert.deepEqual(nextReviewSchedule(missed,day+1,true,true),{stage:0,due:day+2});
  const capped=[day,20,4,4,1,day,5,day+60];
  assert.deepEqual(nextReviewSchedule(capped,day+70,true,true),{stage:5,due:day+130});
  const legacy=[day,3,4,4,1,day];
  assert.deepEqual(nextReviewSchedule(legacy,day+3,true,true),{stage:2,due:day+7});
  assert.deepEqual(nextReviewSchedule(legacy,day+7,true,true),{stage:3,due:day+21});
  const corrupt=[day,3,4,4,1,day,5,999999];
  assert.equal(lessonReviews({'opening-1-a':corrupt},day)[0].due,day+7);
});

test('four added opening tracks preserve the six original IDs and expose both lessons',()=>{
  const expected=['Italian Game','Ruy Lopez','Open Sicilian','French Defense','Queen’s Gambit','King’s Indian Defense','Caro-Kann Defense','Scotch Game','London System','English Opening'];
  assert.deepEqual(studyList.filter(x=>x.focus==='opening').map(x=>[x.id,x.title]),expected.map((title,i)=>['opening-'+(i+1),title]));
  for(let i=7;i<=10;i++){const id='opening-'+i;assert.equal(lessonDoc(id+'-a').chapters.length,2);assert.equal(lessonDoc(id+'-b').chapters.length,2)}
});
