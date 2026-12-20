// Batch only finished games in an isolated worker. A capture isn't necessarily a
// blunder. Report observable patterns separately from engine-confirmed errors.
import {Chess} from "./assets/chess.mjs";
self.onmessage=({data:{pgn,moves,side}})=>{
  try{
    const g=new Chess();
    if(pgn)g.loadPgn(pgn);
    else for(const m of moves)g.move(m);
    const history=g.history({verbose:true});
    let loose=0,checks=0,mated=false;
    history.forEach((m,i)=>{
      if(m.color!==side)return;
      const reply=history[i+1],follow=history[i+2];
      if(!reply)return;
      if(reply.san.endsWith("#"))mated=true;
      if(reply.san.endsWith("+"))checks++;
      if(reply.to===m.to && reply.captured && reply.captured!=="p" && !m.captured &&
        !(follow?.to===m.to && follow.captured))loose++;
    });
    self.postMessage({loose,checks,mated});
  }catch{self.postMessage(null);}
};
