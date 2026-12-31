export type Facts = {
  fen:string; playedMove:string; bestMove:string; playedMoveSan:string; bestMoveSan:string;
  evalBeforeCp:number; evalAfterCp:number; evalSwingCp:number; classification:string;
  hangingSquares:string[]; newHangingSquares:string[]; kingSafetyDeltaCp:number;
  pawnStructureDeltaCp:number; mobilityDeltaCp:number;
  pvSan:{played:string;best:string};
}
export type Tier = 'Beginner'|'Intermediate'|'Advanced';
export type Answer = {takeaway:string; hints:string[]};

function options(d:Facts, tier:Tier) {
  const beginner=tier==='Beginner', advanced=tier==='Advanced';
  const best=d.bestMoveSan, played=d.playedMoveSan, to=d.bestMove.slice(2,4);
  const mate=best.endsWith('#'), check=best.endsWith('+'), capture=best.includes('x');
  const intro=played===best ? best+' is the engine’s first choice.' :
    d.evalSwingCp===0 ? played+' and '+best+' scored equally.' :
    'The engine prefers '+best+' to '+played+'.';
  const reasons:string[]=[];
  if(mate) reasons.push(best+' delivers checkmate.');
  else if(check) reasons.push(best+' gives check, so your opponent has to answer it.');
  if(capture) reasons.push(best+' makes an immediate capture on '+to+'.');
  if(d.newHangingSquares.length) reasons.push('After '+played+', check the capture available against your piece on '+d.newHangingSquares[0]+'.');
  if(d.kingSafetyDeltaCp < -10) reasons.push(beginner?'Compare how safe the two kings are after each move.':'The king safety balance is worse after '+played+'.');
  if(d.pawnStructureDeltaCp < -10) reasons.push('The engine scores the pawn structure more favorably after '+best+'.');
  if(d.mobilityDeltaCp < -10) reasons.push(beginner?'Count how many safe squares the pieces can reach after each move.':'The mobility score favors '+best+'.');
  if(advanced && d.evalSwingCp<0 && Math.max(Math.abs(d.evalBeforeCp),Math.abs(d.evalAfterCp))<29000)
    reasons.push('The search scores '+played+' '+(-d.evalSwingCp)+' centipawns below '+best+'.');
  reasons.push(beginner?'Play out each line and look at your opponent’s first reply.':
    advanced?'Compare the strongest replies before committing to a candidate.':'Compare the checks and captures available in each line.');
  const theme = mate ? 'Look for a way to cover every escape from check.' :
    check ? 'Look for a forcing check.' : capture ? 'Look for a favorable exchange.' :
    best.includes('=') ? 'Look for a pawn close to promotion.' :
    'Look for a quiet move that improves your position.';
  // A bare pawn destination is already its exact SAN. Give only the file.
  const target = /^[a-h][1-8]/.test(best) ? 'Consider a pawn on the '+to[0]+'-file.' :
    'Focus on the '+to+' square.';
  const tactic = mate ? 'deliver mate' : check ? 'give check' : capture ? 'make the capture' :
    best.includes('=') ? 'promote' : best.startsWith('O-O') ? 'castle' : 'test the best-scoring continuation';
  return {
    takeaway:reasons.map(r=>intro+' '+r),
    theme:[theme, theme+' Compare it with your first instinct.'],
    target:[target, target+' Check which pieces control that file.'],
    tactic:['Try '+best+' to '+tactic+'.', 'Calculate '+best+' first to '+tactic+'.']
  };
}
// Without an external model, use the same verified choices directly.
// Do not populate the provider cache with these answers.
export function engineLesson(facts:Facts,tier:Tier):Answer {
  const menu=options(facts,tier);
  return {takeaway:'Crownforge · '+menu.takeaway[0],
    hints:[menu.theme[0],menu.target[0],menu.tactic[0]]};
}
const fields=['takeaway','theme','target','tactic'] as const;
const system='You are GM Academy’s chess coach. Choose the most instructive two-sentence takeaway and three progressive hints for each student. Use only the supplied engine facts. Never invent, alter or infer a move outside pvSan. Never add prose or annotate a move. Level 1 is the strategic theme, level 2 a target, and only level 3 may reveal the move. Return the exact chosen text from each list in the schema. Prefer specific tactical evidence over generic advice.';

// Closed choices are generated from verified facts only. Revalidate even
// structured output and refuse all extra prose, including on provider errors.
export async function generate(points:Facts[], tier:Tier, key:string) {
  const menus=points.map(p=>options(p,tier));
  const obj=(properties:Record<string, unknown>)=>({type:'object',properties,
    required:Object.keys(properties),additionalProperties:false});
  const schema=obj(Object.fromEntries(menus.map((menu,i)=>['p'+i,
    obj(Object.fromEntries(fields.map(f=>[f,{type:'string',enum:menu[f]}])))])));
  const response=await fetch('https://api.openai.com/v1/chat/completions',{
    method:'POST',signal:AbortSignal.timeout(15000),redirect:'error',
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({model:'gpt-4o-mini',temperature:0,store:false,max_completion_tokens:1600,
      messages:[{role:'system',content:system},{role:'user',content:JSON.stringify({
        tier,positions:points.map(({fen,playedMove,bestMove,...facts},i)=>({id:'p'+i,...facts}))
      })}],response_format:{type:'json_schema',json_schema:{name:'chess_coach',strict:true,schema}}})
  });
  if(!response.ok) throw Error('Coach unavailable');
  const choice=(await response.json()).choices?.[0];
  if(choice?.finish_reason!=='stop'||choice.message?.refusal) throw Error('Incomplete response');
  const output=JSON.parse(choice.message.content);
  return menus.map((menu,i):Answer=>{
    const row=output?.['p'+i];
    for(const f of fields) if(!menu[f].includes(row?.[f])) throw Error('Unverified response');
    return {takeaway:row.takeaway,hints:[row.theme,row.target,row.tactic]};
  });
}
