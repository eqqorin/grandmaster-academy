// Lichess CC0 puzzle packs. Keep first paint, lessons, Rush and daily puzzles
// independent of this optional library. See tools/pack97.mjs for provenance.
const base = new URL("./assets/packs97/", import.meta.url);
const namePattern = /^p\d{3}-[0-9a-f]{12}$/;
const themePattern = /^[a-z][a-zA-Z0-9]{0,24}$/;
const movePattern = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
let current;
const loading = new Map();

async function get(file, {digest, reload=false}={}) {
  const ctrl = new AbortController();
  const deadline = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(new URL(file,base), {
      signal:ctrl.signal, mode:"same-origin", credentials:"omit", redirect:"error",
      cache:reload?"reload":"default"
    });
    if (!r.ok) throw Error("Pack unavailable");
    if (!digest) return await r.json();
    const bytes = await r.arrayBuffer();
    // Content-addressed packs must match their published filename before use.
    if (bytes.byteLength>1000000) throw Error("Pack too large");
    if (!globalThis.crypto?.subtle) throw Error("Pack verification unavailable");
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    const actual = Array.from(hash.slice(0,6),b=>b.toString(16).padStart(2,"0")).join("");
    if (actual!==digest) {
      const error = Error("Pack checksum mismatch");
      error.integrity = true;
      throw error;
    }
    return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  } finally {
    clearTimeout(deadline);
  }
}

function checkedIndex(index) {
  const {schema,total,sets} = index;
  const names = new Set();
  if (schema!==1 || !Array.isArray(sets) || !sets.length || sets.length>999 ||
      total!==sets.reduce((sum,s)=>sum+s.count,0)) throw Error("Invalid puzzle index");
  for (const {name,count,low,high,motifs} of sets) {
    if (!namePattern.test(name) || names.has(name) ||
        !Number.isInteger(count) || count<1 || count>1000 ||
        !Number.isInteger(low) || !Number.isInteger(high) || low<1 || low>high || high>4000 ||
        Object.entries(motifs).some(([key,n])=>!themePattern.test(key) || !Number.isInteger(n) || n<1) ||
        Object.values(motifs).reduce((sum,n)=>sum+n,0)!==count) throw Error("Invalid pack metadata");
    names.add(name);
  }
  return {total,sets};
}

export function catalog97(){
  return current ??= get("index.json?v=97").then(checkedIndex).catch(()=>{
    current = undefined; // A later request can recover from an offline start.
    return {total:0,sets:[]};
  });
}

async function readPack(name) {
  const metadata = (await catalog97()).sets.find(s=>s.name===name);
  if (!metadata) return [];
  const digest = name.slice(-12);
  let rows;
  try { rows = await get(name+".json",{digest}); }
  catch (error) {
    // Recover once from a stale/corrupted HTTP-cache entry, never loop or
    // automatically retry offline/network errors.
    if (!error.integrity) throw error;
    rows = await get(name+".json",{digest,reload:true});
  }
  if (!Array.isArray(rows) || rows.length!==metadata.count) return [];
  const left = new Map(Object.entries(metadata.motifs));
  for (const row of rows) {
    if (!Array.isArray(row) || row.length!==5) return [];
    const [id,fen,moves,rating,theme] = row;
    if (!/^[a-zA-Z0-9]{5}$/.test(id) || typeof fen!=="string" || fen.length>120 ||
        !Array.isArray(moves) || moves.length>31 || !(moves.length%2) ||
        moves.some(move=>!movePattern.test(move)) ||
        !Number.isInteger(rating) || rating<metadata.low || rating>metadata.high ||
        !left.get(theme)) return [];
    left.set(theme,left.get(theme)-1);
  }
  return rows;
}

export async function loadExtra97(name) {
  if(typeof name!=="string" || !namePattern.test(name)) return [];
  // Coalesce concurrent requests only. Do not retain the entire library in RAM.
  if(!loading.has(name)){
    loading.set(name,readPack(name).catch(()=>[]).finally(()=>loading.delete(name)));
  }
  return loading.get(name);
}
