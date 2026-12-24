// Run with node tests/public263.mjs from the repository root.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../assets/chess.mjs';
import {position,examine} from '../game-review/drills.mjs';
import {campaign} from '../game-review/campaign.mjs';

const answers = {
  attack:['Qxf7#','Bxf7#'],
  defend:['Qe7','Qf6','Qg5','Qh4','Ke7','Nh6','d5','g6'],
  skewer:['Rd1+'], loose:['Rxd8'], compare:['Qxd6']
};
for (const [task,expected] of Object.entries(answers)) {
  const options = position(task).moves();
  const successes = options.filter(san=>examine(task,san).success);
  assert.deepEqual(successes.sort(),expected.sort(),task);
  for (const san of options) {
    const g=position(task);
    g.move(san);
    if (task==='defend') assert.equal(expected.includes(san),!g.moves().some(reply=>reply.endsWith('#')));
    if (task==='attack') assert.equal(expected.includes(san),g.isCheckmate());
  }
}
assert.match(examine('attack','Qe2').feedback,/saves the queen/);
assert.match(examine('defend','Nf6').feedback,/Qxf7#/);
assert.match(examine('compare','Qxa8').feedback,/Qxd1#/);
for(const [task,line] of [
  ['defend',['Qe7','Qxf7+','Qxf7']], ['defend',['g6','Qf3','Nf6']],
  ['compare',['Qxd6','Ra1','Rxa1']], ['compare',['Qxa8','Qxd1#']],
  ['skewer',['Rd1+','Ke4','Rxd8']]
]) {
  const game=position(task);
  assert.deepEqual(line.map(m=>game.move(m,{strict:true}).san),line);
}
const attack=new Chess();
attack.loadPgn('1.e4 c5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qe2 e6 5.Nf3 d5 6.exd5 Nxd5 7.O-O Be7 8.d3 O-O 1/2-1/2');
assert.equal(attack.history({verbose:true})[5].after,position('attack').fen());

const tags={utm_source:'youtube',utm_medium:'organic_social',utm_campaign:'academy_chess',utm_content:'20270106_12_tactic'};
assert.deepEqual(campaign(new URLSearchParams({...tags,private:'never',pgn:'never'})),tags);
for(const invalid of [{utm_source:'unknown'},{utm_medium:'paid'},{utm_content:'unrecognized'},{utm_source:'tiktok',utm_content:'20270106_06_lesson'}]) {
  assert.equal(campaign(new URLSearchParams({...tags,...invalid})),null);
}
const read = path=>readFileSync(path,'utf8');
for(const id of Object.keys(answers)) assert.ok(read('game-review/index.html').includes('id="'+id+'" data-task="'+id+'"'));
const map=read('sitemap.xml');
const paths=['game-review','families','coaches','study-room/attacked-queen','study-room/skewer-or-loose-piece',
  'study-room/puzzle-sample','study-room/scholars-mate-defense','study-room/review','study-room/candidates',
  'online-chess-academy','chess-tactics-course','beginner-chess-lessons','advanced-chess-strategy','intermediate-chess-training','curriculum'];
for (const path of paths) {
  const url='https://gmacademy.app/'+path+'/';
  const html=read(path+'/index.html');
  assert.equal(map.split('<loc>'+url+'</loc>').length,2,url);
  assert.ok(html.includes('rel="canonical" href="'+url+'"'),path);
  assert.equal(html.match(/<h1[ >]/g)?.length,1,path);
  assert.match(html,/<meta name="description" content="[^"]+"/);
  assert.match(html,/<meta property="og:image" content="https:\/\/gmacademy\.app\/assets\//);
}
assert.doesNotMatch(map,/<loc>[^<]*[?#]/);
assert.match(read('curriculum/index.html'),/href="\/game-review\/#compare">Competitive/);
assert.match(read('game-review/index.html'),/href="\/\?join=1&amp;next=gameReview"/);
assert.match(read('game-review/index.html'),/href="\/\?account=1&amp;next=gameReview"/);
console.log('Public review, candidate exercise, campaign tags and curriculum links passed.');
