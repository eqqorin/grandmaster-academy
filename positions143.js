// Study-only tools: no engine, lookup or network request in a live match.
import { legalPosition } from './engine140.js';
import { positionKey,part,shards,stride,lookup } from './position-key143.js';

const archive = new URL('./assets/positions143/',import.meta.url);
const maxShard=4_000_000;
export const gameCount=120000;
export function canonicalPosition(fen){
  const game=legalPosition(String(fen).trim());
  return {game,fen:game.fen(),key:positionKey(game.fen())};
}
export function validateManifest(m){
  if(m?.version!==143||m.games!==gameCount||m.license!=='CC BY-SA 4.0'||
    !Array.isArray(m.sizes)||m.sizes.length!==shards||
    m.sizes.some(n=>!Number.isInteger(n)||n<stride||n>maxShard||n%stride)||
    m.sizes.reduce((a,b)=>a+b,0)!==m.positions*stride)throw Error('Invalid archive position index.');
  return m;
}
export function readMatches(bytes,expected,key,game){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==expected)throw Error('Incomplete position data.');
  const legal=new Map(game.moves({verbose:true}).map(m=>[m.lan,m.san])),seen=new Set();
  return lookup(bytes,key).map(r=>{
    if(r.id>=gameCount||seen.has(r.id)||(r.move&&!legal.has(r.move)))throw Error('Invalid archive position record.');
    seen.add(r.id);return {...r,san:r.move?legal.get(r.move):''};
  });
}
async function fetchAsset(name,kind){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),25000);
  try{
    const r=await fetch(new URL(name+'?v=160',archive),{signal:ctrl.signal,credentials:'omit',mode:'same-origin',redirect:'error'});
    if(!r.ok)throw Error('Position data unavailable.');
    return await r[kind]();
  }finally{clearTimeout(timer)}
}
export function positionSearch(load=fetchAsset){
  let manifest;const cache=new Map();
  return async fen=>{
    const {game,key}=canonicalPosition(fen);
    const m=await (manifest??=load('manifest.json','json').then(validateManifest).catch(e=>{manifest=null;throw e}));
    const i=part(key);
    let job=cache.get(i);
    if(job){
      // Refresh recency even for an in-flight hit. Keep popular opening
      // shards warm and let simultaneous requests share the same download.
      cache.delete(i);cache.set(i,job);
    }else{
      if(cache.size>=4)cache.delete(cache.keys().next().value);
      job=load(i+'.bin','arrayBuffer');
      cache.set(i,job);
    }
    try{return readMatches(await job,m.sizes[i],key,game)}
    // A slow, evicted request may finish after a newer request for the same
    // shard. A failure must only discard the exact failed cache entry.
    catch(e){if(cache.get(i)===job)cache.delete(i);throw e}
  };
}
export const searchPosition=positionSearch();
export function continuations(matches,rows,ids){
  const filter=ids instanceof Set?ids:new Set(ids), groups=new Map();
  for(const r of matches){
    if(!filter.has(r.id)||!r.move)continue;
    const item=groups.get(r.move)||{move:r.move,san:r.san,total:0,white:0,black:0,draw:0};
    item.total++;
    const outcome=rows[r.id][5];item[outcome===1?'white':outcome===-1?'black':'draw']++;
    groups.set(r.move,item);
  }
  return [...groups.values()].sort((a,b)=>b.total-a.total||a.san.localeCompare(b.san));
}
const invert={win:'loss',loss:'win',draw:'draw','cursed-win':'blessed-loss','blessed-loss':'cursed-win','maybe-win':'maybe-loss','maybe-loss':'maybe-win',unknown:'unknown', 'syzygy-win':'syzygy-loss','syzygy-loss':'syzygy-win'};
export const outcome={
  win:'Win',loss:'Loss',draw:'Draw','cursed-win':'Win without the 50-move rule','blessed-loss':'Loss without the 50-move rule',
  'maybe-win':'Possible win','maybe-loss':'Possible loss',unknown:'Unknown','syzygy-win':'Win (Syzygy)','syzygy-loss':'Loss (Syzygy)'
};
export function tablebasePosition(fen){
  const {game}=canonicalPosition(fen);
  if(game.board().flat().filter(Boolean).length>7)throw Error('Tablebases support at most seven pieces, including both kings.');
  if(game.fen().split(' ')[2]!=='-')throw Error('This tablebase does not support castling rights.');
  return game;
}
export function interpretTablebase(game,data){
  if(!data||!Object.hasOwn(outcome,data.category)||!Array.isArray(data.moves))throw Error('Tablebase data unavailable.');
  const legal=new Map(game.moves({verbose:true}).map(m=>[m.lan,m.san])),seen=new Set();
  const moves=data.moves.map(m=>{
    if(!legal.has(m.uci)||seen.has(m.uci)||!Object.hasOwn(invert,m.category))throw Error('Invalid tablebase reply.');
    seen.add(m.uci);
    return {uci:m.uci,san:legal.get(m.uci),category:invert[m.category],
      dtz:Number.isInteger(m.dtz)?Math.abs(m.dtz):null};
  });
  if(seen.size!==legal.size)throw Error('Incomplete tablebase reply.');
  return {category:data.category,moves,claim:game.fen().split(' ')[4]>=100};
}
export async function getTablebase(fen,{signal,request=fetch}={}){
  const game=tablebasePosition(fen);
  const url=new URL('https://tablebase.lichess.ovh/standard');url.searchParams.set('fen',game.fen());
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),15000);
  const abort=()=>ctrl.abort();signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)abort();
  try{
    const r=await request(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:ctrl.signal});
    if(!r.ok)throw Error('Tablebase unavailable.');
    return interpretTablebase(game,await r.json());
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}

