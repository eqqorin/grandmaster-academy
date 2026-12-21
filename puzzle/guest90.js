// Standalone browser practice. No profile sync, scores API or network writes.
import {bank} from "./bank.js?v=65";
const key="gm-profile-v81:guest:puzzles90";
const today=()=>Math.floor(Date.now()/86400000);
const empty=()=>({day:today(),turn:0,solved:[],shared:[]});
let memory;
function history(){
  if(window.academyLocalProfile!=="guest")return empty();
  try{
    const h=memory||JSON.parse(localStorage.getItem(key));
    if(h&&Number.isSafeInteger(h.turn)&&h.turn>=0&&Array.isArray(h.solved)&&Array.isArray(h.shared)){
      return h.day===today()?h:{...empty(),shared:h.shared,solved:h.solved};
    }
  }catch{}
  return empty();
}
export function guestDaily(next=false){
  const h=history();
  const turn=h.turn+Number(next);
  const [id,fen]=bank[(h.day+turn)%bank.length];
  const card=!next&&h.current?.id===id?h.current:null;
  return {id,fen,ordinal:turn+1,path:card?.path||[],done:!!card?.done};
}
export function loadPractice([id,fen,line,difficulty],ordinal){
  const h=history();
  const card=ordinal?h.current:h.shared.find(c=>c.id===id);
  const base={id,fen,difficulty,path:[],done:false,assisted:true,ordinal};
  if(!card||card.id!==id||card.ordinal!==ordinal)return base;
  // Restore only progress through the bundled solution, never a stored FEN.
  const ply=card.ply;
  if(!Number.isInteger(ply)||ply<0||ply>line.length||ply<line.length&&ply%2)return base;
  return {...base,path:line.slice(0,ply),done:ply===line.length,
    hint:card.hint&&line[ply]?.slice(0,2),verdict:card.reveal?"solution":""};
}
export function savePractice(s){
  if(window.academyLocalProfile!=="guest")return;
  const h=history();
  const card={id:s.id,ordinal:s.ordinal,ply:s.path.length,hint:!!s.hint,done:s.done,reveal:s.verdict==="solution"};
  if(s.ordinal){
    if(bank[(h.day+s.ordinal-1)%bank.length][0]!==s.id)return;
    h.turn=s.ordinal-1;
    h.current={...card,path:s.path};
  }else h.shared=[card,...h.shared.filter(c=>c.id!==s.id)].slice(0,40);
  if(s.done&&!card.reveal&&!h.solved.includes(s.id))h.solved.push(s.id);
  try{
    localStorage.setItem(key,JSON.stringify(h));
    memory=null;
  }catch{memory=h;}
  return {total:h.solved.length,temporary:!!memory};
}
