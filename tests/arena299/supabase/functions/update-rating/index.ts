import {createClient} from 'npm:@supabase/supabase-js@2'
import postgres from 'npm:postgres@3.4.7'
import {rate} from '../_shared/rating.ts'
import {timingSafeEqual} from 'node:crypto'
const sql=postgres(Deno.env.get('RATING_DATABASE_URL')!,{max:1,prepare:false,ssl:'require'})
Deno.serve(async req=>{
  const key=Deno.env.get('RATING_TOKEN')||''
  const bytes=new TextEncoder()
  const a=bytes.encode(req.headers.get('x-arena-token')||''), b=bytes.encode(key)
  if(req.method!=='POST'||b.length<32||a.length!==b.length||!timingSafeEqual(a,b))
    return new Response('Denied',{status:403})
  const count=await sql.begin(async tx=>{
    await tx`select pg_advisory_xact_lock(792861)`
    const rows=await tx`select id,state from arena.games where finished is not null
      and rated_at is null order by finished,id limit 20 for update`
    for(const {id,state:g} of rows){
      if(g.rated){
        if(!['1-0','0-1','1/2-1/2'].includes(g.outcome))throw Error('Invalid result')
        const seats=[g.white,g.black]
        const ratings=await tx`select player,r,rd,sigma from arena.ratings
          where player in (${g.white},${g.black}) and seconds=${g.seconds} order by player for update`
        const p=seats.map(player=>{
          const row=ratings.find(x=>x.player===player)!
          return {r:Number(row.r),rd:Number(row.rd),sigma:Number(row.sigma)}
        })
        for(const i of [0,1]){
          const score=g.outcome==='1/2-1/2'?.5:Number(g.outcome===['1-0','0-1'][i])
          const n=rate(p[i],[{op:p[1-i],score}])
          await tx`update arena.ratings set r=${n.r},rd=${n.rd},sigma=${n.sigma}
             where player=${seats[i]} and seconds=${g.seconds}`
          await tx`insert into arena.history values(${id},${seats[i]},${tx.json(p[i])},${tx.json(n)})`
        }
      }
      await tx`update arena.games set rated_at=now() where id=${id}`
    }
    return rows.length
  })
  const bucket=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!).storage.from('arena-pgn')
  const jobs=await sql`select id,state from arena.games where rated_at is not null and archived_at is null order by finished limit 5`
  for(const {id,state:g} of jobs){
    for(const player of [g.white,g.black]){
      const {error}=await bucket.upload(player+'/'+id+'.pgn',new Blob([g.pgn]),{upsert:true,contentType:'application/x-chess-pgn'})
      if(error)throw error
    }
    await sql`update arena.games set archived_at=now() where id=${id}`
  }
  return Response.json({count})
})
