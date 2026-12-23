import { Chess } from "./assets/chess.mjs";

const maxBytes=1_000_000;
const result=/^(?:1-0|0-1|1\/2-1\/2|\*)$/;
const el=id=>document.getElementById(id);

// Locate game boundaries without interpreting the moves. Header-like text in
// a multiline comment, engine tags and results in variations are not games.
export function splitPgn123(text){
  if(!text.trim())throw Error("This file is empty. Choose a PGN with moves.");
  if(text.includes("\0"))throw Error("Choose a plain text PGN saved as UTF-8.");
  const games=[];
  let chunk=[],comment=false,depth=0,started=false,ended=false;
  function finish(){
    const game=chunk.join("\n").trim();
    if(game)games.push(game);
    if(games.length>100)throw Error("Split this collection into files of up to 100 games.");
    chunk=[];started=ended=false;
  }
  for(const line of text.replace(/^\uFEFF/,"").split(/\r\n?|\n/)){
    if(!comment&&line.startsWith("%"))continue;
    if(!comment&&!depth&&/^\s*\[\w+\s+"/.test(line)){
      if(started)finish();
      chunk.push(line);
      continue;
    }
    let top="";
    for(const c of line){
      if(comment){if(c==="}")comment=false;continue;}
      if(c===";")break;
      if(c==="{"){comment=true;top+=" ";}
      else if(c==="("){depth++;top+=" ";}
      else if(c===")")depth--;
      else if(!depth)top+=c;
    }
    if(top.trim()){
      if(ended)finish();
      started=true;
      ended=result.test(top.trim().split(/\s+/).at(-1));
    }
    chunk.push(line);
  }
  finish();
  if(!games.length)throw Error("Choose a PGN with moves.");
  return games;
}

export async function readPgn123(file){
  if(!/\.(pgn|txt)$/i.test(file.name))throw Error("Choose a .pgn or .txt file.");
  if(file.size>maxBytes)throw Error("File too large. Choose a PGN up to 1 MB.");
  let text;
  try{text=await file.text();}
  catch{throw Error("Couldn’t read this file. Save a copy on your device and try again.");}
  return splitPgn123(text);
}

export function parsePgn123(text,limit,checkPosition){
  if(text.length>100000)throw Error("Use a shorter game or remove long annotations. Each game can contain up to 100,000 characters.");
  const source=new Chess();
  try{source.loadPgn(text);}
  catch(e){
    if(/FEN/i.test(e.message))throw Error("Check the starting position in the FEN tag.");
    if(/Invalid move/.test(e.message))throw Error("A move is illegal. Check the moves and starting position.");
    throw Error("Couldn’t parse this game. Check its PGN headers and move notation.");
  }
  const headers=source.getHeaders();
  if(headers.Variant&&!/^(standard|chess|normal|from position)$/i.test(headers.Variant))
    throw Error("Choose a standard chess game.");
  if(headers.SetUp==="1"&&!headers.FEN)throw Error("The starting FEN is missing.");
  const history=source.history({verbose:true});
  if(!history.length)throw Error("No moves found. Choose a PGN that includes the game moves.");
  if(history.length>limit)throw Error("Choose a game with up to "+limit+" half-moves.");
  // Rebuild only the selected main line, dropping comments, links and names.
  let game;
  try{
    const first=history[0].before;
    game=new Chess(checkPosition?checkPosition(first):first);
    for(const m of history){
      if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m.lan))throw Error();
      game.move(m.lan);
    }
  }catch{throw Error("Check the starting position and moves. Use standard chess without skipped turns.");}
  if(result.test(headers.Result))game.setHeader("Result",headers.Result);
  return {game,history};
}

function title(text,index){
  const header=key=>new RegExp('^\\s*\\['+key+'\\s+"([^"\\n]{1,64})"','mi').exec(text)?.[1]
    ?.replace(/[\u202a-\u202e\u2066-\u2069]/g,"");
  const white=header("White"),black=header("Black");
  return (index+1)+". "+(white&&black?white+" vs "+black:header("Event")||"Game "+(index+1));
}

function picker({root,id,limit,checkPosition,busy,hasWork,apply,success}){
  const box=document.createElement("div");
  box.className="pgn123";
  box.innerHTML='<label><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>'+
    'Import PGN file<input type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain"></label>'+
    '<small>Read locally · Up to 1 MB · Main line only</small>'+
    '<div hidden><span hidden><bdi aria-hidden="true"></bdi><select aria-label="Choose a game from the PGN"></select></span><button type="button">Open game</button></div>'+
    '<p role="status"></p>';
  root.before(box);
  const file=box.querySelector("input"),choice=box.querySelector("select"),bar=box.querySelector("div"),
    selectedName=box.querySelector("bdi"),
    button=box.querySelector("button"),status=box.querySelector("p");
  file.id=id;
  status.id=id+"Status";
  const help=box.querySelector("small");
  help.id=id+"Help";
  file.setAttribute("aria-describedby",help.id+" "+status.id);
  let revision=0,games=[];
  function reset(){
    revision++;
    games=[];
    selectedName.textContent="";
    choice.replaceChildren();
    bar.hidden=true;
    status.textContent="";
    file.value="";
  }
  function report(message,error=false){
    status.textContent=message;
    status.classList.toggle("error123",error);
  }
  function blocked(){
    if(window.inMatch){report("Finish your live match before importing.",true);return true;}
    if(busy()){report("Reopen this tool when it’s ready to import.",true);return true;}
    return false;
  }
  function open(replace=false){
    if(blocked()||!games.length)return;
    const index=Number(choice.value||0);
    let data;
    try{data=parsePgn123(games[index],limit,checkPosition);}
    catch(e){report(e.message,true);return;}
    if(!replace&&hasWork()){
      bar.hidden=false;
      button.textContent="Replace game";
      report("Your current game will be replaced.");
      return;
    }
    apply(data);
    if(games.length===1)reset();
    else button.textContent="Replace game";
    report("Loaded "+data.history.length+" half-move"+(data.history.length===1?"":"s")+". "+success);
  }
  button.onclick=()=>open(true);
  choice.onchange=()=>{
    selectedName.textContent=choice.selectedOptions[0].textContent;
    button.textContent=hasWork()?"Replace game":"Open game";
    report(hasWork()?"Your current game will be replaced.":"Choose Open game to load the selected line.");
  };
  file.onchange=async()=>{
    const selected=file.files[0];
    if(!selected)return;
    reset();
    if(blocked())return;
    const token=revision;
    report("Reading PGN…");
    try{
      const parts=await readPgn123(selected);
      if(token!==revision||blocked())return;
      games=parts;
      choice.parentElement.hidden=games.length===1;
      if(games.length===1)return open();
      games.forEach((game,i)=>choice.append(new Option(title(game,i),String(i))));
      selectedName.textContent=choice.selectedOptions[0].textContent;
      bar.hidden=false;
      button.textContent=hasWork()?"Replace game":"Open game";
      report(games.length+" games found. Choose a game.");
    }catch(e){if(token===revision)report(e.message,true);}
  };
  for(const event of ["identityChanged","liveStart","visit","pagehide"])window.addEventListener(event,reset);
}

export function installPgn123({checkPosition,hasLine,loadLine,isActive}){
  picker({root:el("workbench66"),id:"analysisFile123",limit:240,checkPosition,
    busy:()=>!isActive(),hasWork:hasLine,apply:loadLine,
    success:"Use Start to replay from the beginning."});
}

export function installReviewPgn(checkPosition){
  const input=el("reviewPGN");
  picker({root:el("reviewSetup").querySelector('label[for="reviewPGN"]'),id:"reviewFile123",
    limit:600,checkPosition,busy:()=>input.disabled||el("gameReview").classList.contains("hidden"),
    hasWork:()=>!!input.value.trim(),success:"Choose your side and select Analyze game.",
    apply:({game})=>{
      input.value=game.pgn();
      input.dispatchEvent(new Event("input",{bubbles:true}));
    }});
}
