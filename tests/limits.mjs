import {start} from './game-db.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=await start()
await db.exec(readFileSync('supabase/migrations/202610010004_guest_limits.sql','utf8'))
const take=async create=>(await db.query('select public.guest_budget($1,$2,$3) as ok',['a'.repeat(64),'b'.repeat(64),create])).rows[0].ok
for(let i=0;i<10;i++)assert(await take(true))
assert.equal(await take(true),false)
assert(await take(false))
await db.exec('set role anon')
await assert.rejects(take(false),/permission denied/)
await db.close()
console.log('Guest limits passed')
