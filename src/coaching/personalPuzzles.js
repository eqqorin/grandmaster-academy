import {Chess} from '../../assets/chess.mjs';
import {member,request} from './client.js';

const table='/rest/v1/personal_puzzles';
const sourceMoves = (moves) => moves.map(m=>({fen:m.before,played:m.lan,side:m.color}));
export function replay({pgn,moves,initialFen}) {
  const game=new Chess(initialFen);
  if(pgn)game.loadPgn(pgn);
  else for(const move of moves)game.move(move);
  return sourceMoves(game.history({verbose:true}));
}
async function fingerprint(rows) {
  const bytes=new TextEncoder().encode(rows[0].fen+' '+rows.map(m=>m.played).join(' '));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return 'local-'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
function validLine(fen,pv){
  if(!Array.isArray(pv)||!pv.length)return false;
  try{
    const board=new Chess(fen);
    return pv.every(move=>board.move(move).lan===move);
  }catch{return false;}
}
function theme(d){
  if(d.bestMoveSan.endsWith('#'))return 'Mate in one';
  if(d.bestMoveSan.includes('='))return 'Promotion';
  if(d.bestMoveSan.endsWith('+'))return 'Forcing check';
  if(d.bestMoveSan.includes('x'))return 'Capture';
  if(d.newHangingSquares.length)return 'Loose pieces';
  if(d.kingSafetyDeltaCp < -10)return 'King safety';
  return 'Find the best move';
}
export function selectPuzzles(points, source, owner, rating=1200) {
  const unique=new Set(), puzzles=[];
  for(const d of [...points].sort((a,b)=>a.evalSwingCp-b.evalSwingCp)){
    // Scores are relative to the mover. A positive swing is not a missed win.
    if(!d.second || d.playedMove===d.bestMove || d.second.pv?.[0]===d.bestMove ||
       ![d.evalBeforeCp,d.evalAfterCp,d.evalSwingCp,d.second.scoreCp].every(Number.isInteger) ||
       d.evalSwingCp!==d.evalAfterCp-d.evalBeforeCp || d.evalSwingCp > -200 ||
       d.evalBeforeCp-d.second.scoreCp < 150 || d.bestMove!==d.pv?.[0] ||
       unique.has(d.fen) || !validLine(d.fen,d.pv) || !validLine(d.fen,d.second.pv))continue;
    unique.add(d.fen);
    puzzles.push({user_id:owner,source_game_id:source,slot:puzzles.length+1,fen:d.fen,
      solution_pv:d.pv,theme_tag:theme(d),
      rating_estimate:Math.min(3200,Math.max(100,Math.round(Number(rating)||1200)))});
    if(puzzles.length===2)break;
  }
  return puzzles;
}

const jobs=new Map();
export async function collect({rows,side,id,rating}) {
  if(!rows.length || !['w','b'].includes(side))return [];
  const current=await member();
  if(!current)return [];
  const owner=current.id, source=id?String(id):await fingerprint(rows);
  const key=JSON.stringify([owner,source,side]);
  if(jobs.has(key))return jobs.get(key);
  const work=(async()=>{
    const {analyzeMoveWithDiagnostics}=await import('../engine/engineAdapter.js?coach');
    const points=[];
    for(const [ply,row] of rows.entries()){
      if(globalThis.inMatch)throw Error('Review paused during live play.');
      if(row.side!==side || row.fen.split(' ')[1]!==side)continue;
      try{
        const d=await analyzeMoveWithDiagnostics(row.fen,row.played);
        points.push({...d,ply});
      }catch(e){
        // No partial Multi-PV scores on a budget overrun or terminal draw.
        if(!/budget exceeded|drawn position|No legal moves/.test(e.message))throw e;
      }
    }
    const puzzles=selectPuzzles(points,source,owner,rating);
    if(puzzles.length){
      // Ignore conflicts on either source slot or position. Never reset scheduling.
      try {
        await request('/rest/v1/rpc/save_personal_puzzles',{p_puzzles:puzzles},{owner});
        window.dispatchEvent(new Event('personalPuzzlesChanged'));
      } catch {
        window.dispatchEvent(new Event('personalPuzzlesUnavailable'));
      }
    }
    return points.filter(d=>d.evalSwingCp<=-50)
      .sort((a,b)=>a.evalSwingCp-b.evalSwingCp||a.ply-b.ply).slice(0,5);
  })();
  jobs.set(key,work);
  try{return await work;}finally{jobs.delete(key);}
}
export async function nextPuzzle(){
  const [first]=await request(table+'?select=id,user_id,fen,solution_pv,theme_tag,rating_estimate,solved_count,next_review_at&order=next_review_at.asc&limit=1');
  return first;
}
export function grade(puzzle,move){
  return request('/rest/v1/rpc/review_personal_puzzle',
    {p_id:puzzle.id,p_due:puzzle.next_review_at,p_move:move},{owner:puzzle.user_id});
}
