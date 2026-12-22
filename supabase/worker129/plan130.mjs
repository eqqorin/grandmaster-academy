// The service-only claim binds this compact plan to the version of the
// finished game. A negative ply records that the previous move was a capture.
// Only a successful full legal replay may create a plan.
export function prepare(job,sample) {
  const {moves,plan}=job;
  if(plan==null){
    const rows=sample(moves);
    return {rows,checkpoint:plan===null ? {plan:rows.map(row=>row.recapture?-row.ply:row.ply)} : {}};
  }
  if(!Array.isArray(plan)||plan.length>36||!Array.isArray(moves)||moves.length>600||
     moves.some(m=>typeof m!=="string"||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)))
    throw Error("Invalid review plan");
  let previous=20;
  const sides={w:0,b:0};
  const rows=plan.map(index=>{
    const ply=Math.abs(index),side=ply%2?"w":"b";
    if(!Number.isInteger(index)||ply<=previous||ply>moves.length||++sides[side]>18)
      throw Error("Invalid review position");
    previous=ply;
    return {ply,side,played:moves[ply-1],recapture:index<0?moves[ply-2].slice(2,4):null};
  });
  return {rows,checkpoint:{}};
}
