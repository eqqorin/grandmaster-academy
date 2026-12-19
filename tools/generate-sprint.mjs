// Pipe output to a private file outside the site. Never publish the generated bank.
import {Chess} from "../assets/chess.mjs";
import {randomInt} from "node:crypto";
const count=Number(process.argv[2]||365);
if(!Number.isInteger(count)||count<5||count>5000)throw Error("Choose 5–5000 positions");
const pick=arr=>arr[randomInt(arr.length)], rows=new Map();
const square=()=>pick("abcdefgh")+pick("12345678");
while(rows.size<count){
  const g=new Chess();
  g.clear();
  const side=pick("wb"), other=side==="w"?"b":"w";
  const king=pick("abcdefgh")+pick("18");
  const place=(type,color)=>{
    let s=square();
    while(g.get(s))s=square();
    g.put({type,color},s);
  };
  g.put({type:"k",color:other},king);
  place("k",side);
  for(const p of pick(["qr","rbn","qnb","qbnr","rrnb","qrb"]))place(p,side);
  for(let i=0,n=randomInt(4);i<n;i++)place(pick("nbr"),other);
  const fen=g.fen().split(" ")[0]+" "+side+" - - 0 1";
  if(rows.has(fen))continue;
  const game=new Chess(fen);
  if(game.isAttacked(king,side)||game.isCheck())continue;
  const mates=game.moves().filter(m=>m.endsWith("#"));
  if(mates.length!==1)continue;
  const answer=game.move(mates[0]).lan;
  if(!game.isCheckmate()||!/^[a-h][1-8][a-h][1-8]$/.test(answer))throw Error("Invalid mate");
  rows.set(fen,answer);
}
console.log("insert into academy.sprint_bank(fen,answer) values\n"+
  [...rows].map(([fen,a])=>"('"+fen+"','"+a+"')").join(",\n")+"\non conflict (fen) do nothing;");
