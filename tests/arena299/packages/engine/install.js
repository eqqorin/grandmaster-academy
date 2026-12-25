import {createRequire} from 'node:module'
import {mkdirSync,copyFileSync} from 'node:fs'
import {basename,join} from 'node:path'
const require=createRequire(import.meta.url)
const js=require('stockfish').findEngine('lite-single')
const out='apps/web/public/engine'
mkdirSync(out,{recursive:true})
for(const f of [js,js.replace(/\.js$/,'.wasm')])copyFileSync(f,join(out,basename(f)))
if(basename(js)!=='stockfish-19-lite-single.js')throw Error('Check worker filename before build')
