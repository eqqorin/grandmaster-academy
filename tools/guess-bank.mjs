// Node 24. Feed the first 4,000,000 bytes of the January 2025 standard
// Lichess CC0 export. Output is for a privileged, one-time database import.
// Keep it outside the Pages tree. Never export names, game IDs or chat.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { constants, zstdDecompressSync } from "node:zlib";
import { Chess } from "../assets/chess.mjs";

const input=readFileSync(0);
if(createHash("sha256").update(input).digest("hex")!=="4f47d10c2b034470f3883841f9abe8264c69ad35bf08d792db02384dfcf5e294")
  throw Error("Unexpected archive prefix. See V88.md.");
const pgn=zstdDecompressSync(input,{finishFlush:constants.ZSTD_e_continue}).toString("utf8");
const buckets=new Map(),seen=new Set();
for(const block of pgn.split(/(?=^\[Event ")/m).slice(0,-1)){
  const [head,body]=block.split("\n\n");
  const h=Object.fromEntries([...head.matchAll(/^\[(\w+) "([^"]*)"\]$/gm)].map(m=>m.slice(1)));
  const kind=/^Rated (Blitz|Rapid) game$/.exec(h.Event)?.[1];
  if(!kind||h.Termination!=="Normal"||h.WhiteTitle==="BOT"||h.BlackTitle==="BOT"||h.FEN)continue;
  const {Result:result,TimeControl:clock}=h;
  if(!["1-0","0-1","1/2-1/2"].includes(result)||!/^\d{1,4}\+\d{1,3}$/.test(clock))continue;
  const w=Number(h.WhiteElo),b=Number(h.BlackElo);
  if(![w,b].every(v=>Number.isInteger(v)&&v>=400&&v<=3000)||Math.abs(w-b)>350)continue;
  if(![h.WhiteRatingDiff,h.BlackRatingDiff].every(v=>Math.abs(Number(v))<=14))continue;
  const moves=body.replace(/\{[^}]*\}|\d+\.+|[!?]/g," ").trim().split(/\s+/);
  if(moves.pop()!==result||moves.length<24||moves.length>90||!moves.every(s=>/^[a-h1-8KQRBNOx=+#-]+$/.test(s)))continue;
  const line=moves.join(" ");
  if(seen.has(line))continue;
  seen.add(line);
  const band=Math.floor((w+b)/400);
  if(!buckets.has(band))buckets.set(band,[]);
  buckets.get(band).push({w,b,kind,clock,result,line});
}
// Round-robin across rating bands before the database randomizes the order.
const rows=[];
for(let i=0;rows.length<1000;i++){
  if(![...buckets.values()].some(bucket=>bucket[i]))throw Error("Too few complete games");
  candidate: for(const bucket of buckets.values()){
    const game=bucket[i];
    if(!game||rows.length>=1000)continue;
    const chess=new Chess();
    for(const san of game.line.split(" ")){
      if(chess.isGameOver())continue candidate;
      if(chess.move(san,{strict:true}).san!==san)throw Error("Invalid replay");
    }
    if(chess.isCheckmate()&&game.result!==(chess.turn()==="w"?"0-1":"1-0"))throw Error("Invalid result");
    rows.push(game);
  }
}
console.error("Validated",rows.length,"distinct games,",rows.reduce((n,g)=>n+g.line.split(" ").length,0),"plies,",rows.filter(g=>g.kind==="Rapid").length,"rapid");
console.log("insert into academy.guess_games(w,b,kind,clock,result,line) values");
console.log(rows.map(({w,b,kind,clock,result,line})=>"("+w+","+b+",'"+kind+"','"+clock+"','"+result+"','"+line+"')").join(",\n")+" on conflict(line) do nothing;");
