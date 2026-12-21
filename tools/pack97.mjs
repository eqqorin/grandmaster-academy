// Run from the project root with Node 24. Use: node tools/pack97.mjs [data-dir]
// This is an offline build step. Browsers only fetch the current rating pack.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { Chess } from "../assets/chess.mjs";

// CC0 Lichess export, via an immutable mirror of the original CSV fields.
// https://database.lichess.org/#puzzles
const source = "https://raw.githubusercontent.com/jupiutrera/open-chess/6a5b0d7dead5da5f19e887094b5f727ab69fd527/public/data/puzzles/";
const folder = new URL("../assets/packs97/", import.meta.url);
const bundled = JSON.parse(await readFile(new URL("../assets/problems.json", import.meta.url)));
const key = fen => fen.split(" ").slice(0,4).join(" ");
const ids = new Set(bundled.map(r => r[0]));
const positions = new Set(bundled.map(r => key(r[1])));
const tags = [
  "mateIn1", "mateIn2", "mateIn3", "skewer", "pin", "fork", "discoveredAttack",
  "sacrifice", "pawnEndgame", "rookEndgame", "hangingPiece", "deflection", "attraction",
  "clearance", "interference", "quietMove", "defensiveMove", "endgame"
];
const chess = new Chess();
const counts = { duplicateID:0, duplicatePosition:0, invalid:0 };
const packs = [];
let batch = [];
async function getBand(band){
  const file = "r" + band + ".json";
  if (process.argv[2]) return JSON.parse(await readFile(join(process.argv[2],file),"utf8"));
  const response = await fetch(source + file, {signal: AbortSignal.timeout(60000)});
  if (!response.ok) throw Error("Unable to load " + file + " (" + response.status + ")");
  return response.json();
}

function convert(row){
  const [id,before,uci,rating,themes] = row;
  if(ids.has(id)){counts.duplicateID++;return;}
  const fields = themes.split(" ");
  const theme = tags.find(tag=>fields.includes(tag)) || "tactics";
  const moves = uci.split(" ");
  const first = moves.shift();
  if(!/^[a-zA-Z0-9]{5}$/.test(id) || !Number.isInteger(rating) || rating<1 || rating>4000 ||
    !moves.length || !(moves.length%2) || moves.length>31) throw Error("bad row");
  chess.load(before);
  const enemy = chess.turn() === "w" ? "b" : "w";
  const king = chess.findPiece({type:"k", color:enemy})[0];
  if(!king || chess.isAttacked(king,chess.turn())) throw Error("illegal position");
  const play = move => {
    if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) throw Error("invalid move");
    const played = chess.move({from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]});
    if(played.lan!==move) throw Error("move mismatch");
  };
  // Lichess records the opponent's last move before the solving line.
  play(first);
  const fen = chess.fen(), position = key(fen);
  if(positions.has(position)){counts.duplicatePosition++;return;}
  for(const move of moves){
    if(chess.isGameOver()) throw Error("line after result");
    play(move);
  }
  if(theme.startsWith("mateIn") &&
    (!chess.isCheckmate() || moves.length!==Number(theme.at(-1))*2-1)) throw Error("mate mismatch");
  ids.add(id);
  positions.add(position);
  return [id,fen,moves,rating,theme];
}

async function emit(){
  if(!batch.length) return;
  const text = JSON.stringify(batch) + "\n";
  const hash = createHash("sha256").update(text).digest("hex").slice(0,12);
  const name = "p"+String(packs.length+1).padStart(3,"0")+"-"+hash;
  const ratings = batch.map(row => row[3]), motifs = {};
  for(const row of batch) motifs[row[4]] = (motifs[row[4]]||0)+1;
  packs.push({name,count:batch.length,low:Math.min(...ratings),high:Math.max(...ratings),motifs});
  await writeFile(new URL(name+".json",folder),text);
  batch = [];
}

await mkdir(folder,{recursive:true});
for(let band=400;band<=2900;band+=100){
  const rows = await getBand(band);
  if(!Array.isArray(rows) || rows.length!==4000) throw Error("Incomplete source band "+band);
  for(const row of rows){
    let entry;
    try { entry = convert(row); }
    catch(err){
      if (++counts.invalid<=5) console.warn(row[0], err.message);
      continue;
    }
    if(!entry) continue;
    batch.push(entry);
    if(batch.length===1000) await emit();
  }
  await emit();
  console.log("Processed band",band,"packs",packs.length);
}
const total = packs.reduce((acc,p)=>acc+p.count,0);
if(total<100000) throw Error("Expected at least 100000 extra positions");
const index = {schema:1, source, license:"CC0-1.0", total, sets:packs};
await writeFile(new URL("index.json",folder),JSON.stringify(index)+"\n");
console.log({total,...counts});
