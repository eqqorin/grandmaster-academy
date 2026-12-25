import test from 'node:test'
import assert from 'node:assert/strict'
import {start,step,pair} from '../apps/game-server/rules.ts'
import {rate} from '../supabase/functions/_shared/rating.ts'
import {review} from '../apps/game-server/review.ts'
const initial=()=>start('w','b',60,true,100)
test('Glickman reference period',()=>{
 const n=rate({r:1500,rd:200,sigma:.06},[[1400,30,1],[1550,100,0],[1700,300,0]]
   .map(([r,rd,score])=>({op:{r,rd,sigma:.06},score})))
 assert.ok(Math.abs(n.r-1464.06)<.01&&Math.abs(n.rd-151.52)<.01&&Math.abs(n.sigma-.059996)<.000001)
})
test('closest eligible pool and rating',()=>{
 const q=[1200,1351,1210,1201,1202].map((r,i)=>({player:String(i),r,entered:i,seconds:i===3?300:60,rated:i!==4}))
 assert.equal(pair(q)?.[1].player,'2')
 assert.equal(pair(q.slice(0,2)),undefined)
})
test('illegal, unseated, wrong side and duplicate',()=>{
 const g=initial()
 for(const [u,m] of [['w','e2e5'],['x','e2e4'],['b','e7e5'],['w','e2e4q']])
   assert.throws(()=>step(g,u,'move',200,m))
 const n=step(g,'w','move',200,'e2e4')
 assert.throws(()=>step(n,'w','move',300,'e2e4'))
 assert.equal(g.moves.length,0)
 assert.deepEqual(n.remaining,[59900,60000])
})
test('durable replay and mate',()=>{
 let g=initial()
 for(const [i,m] of ['f2f3','e7e5','g2g4','d8h4'].entries())
   g=step(JSON.parse(JSON.stringify(g)),i%2?'b':'w','move',200+100*i,m)
 assert.equal(g.outcome,'0-1')
 assert.match(g.pgn,/Qh4#/)
 assert.throws(()=>step(g,'w','resign',600))
})
test('deadline takes precedence, draws require both seats',()=>{
 const g=step(initial(),'w','draw',200)
 assert.throws(()=>step(g,'w','draw',300))
 assert.equal(step(g,'b','draw',400).outcome,'1/2-1/2')
 assert.equal(step(g,'w','move',60100,'e2e4').reason,'time')
 assert.equal(step(g,'b','resign',600).outcome,'1-0')
})
test('threefold repetition',()=>{
 let g=initial()
 for(const [i,m] of Array(2).fill(['g1f3','g8f6','f3g1','f6g8']).flat().entries())
   g=step(g,i%2?'b':'w','move',200+i,m)
 assert.equal(g.reason,'repetition')
})
test('timing signals never change the result',()=>{
 const g=initial()
 g.times=Array(40).fill(1500)
 assert.ok(review(g,0))
 assert.equal(g.outcome,'')
})

test('castling and en passant',()=>{
 for(const line of [['e2e4','e7e5','g1f3','b8c6','f1c4','f8c5','e1g1'],['e2e4','a7a6','e4e5','d7d5','e5d6']]){
   let g=initial()
   for(const [i,m] of line.entries())g=step(g,i%2?'b':'w','move',200+i,m)
   assert.deepEqual(g.moves,line)
 }
})
test('underpromotion and a declined draw',()=>{
 let g=initial()
 for(const [i,m] of ['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2','b7a8n'].entries())
   g=step(g,i%2?'b':'w','move',200+i,m)
 g=step(g,'w','draw',300)
 assert.equal(step(g,'b','decline',400).offer,'')
})
