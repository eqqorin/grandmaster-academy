// Crownforge UCI reports the score for the side to move, which is the bot
// during the probe. Keep the band symmetric across colors. No player ratings
// or persistent profile changes are involved.
export function probeScore(line,previous=null){
  if(!line.startsWith('info ') || /\b(?:lowerbound|upperbound)\b/.test(line))return previous;
  const pv=line.match(/\bmultipv (\d+)/);
  if(pv&&pv[1]!=='1')return previous;
  const score=line.match(/\bscore (cp|mate) (-?\d+)\b/);
  if(!score)return previous;
  const value=Number(score[2]);
  return score[1]==='mate'?Math.sign(value)*10000:value;
}
export function replyBand(cp){
  if(!Number.isFinite(cp))return {skill:5,note:'Standard reply'};
  if(cp>=220)return {skill:0,note:'Easier reply · You’re behind'};
  if(cp>=90)return {skill:2,note:'Gentler reply · You’re slightly behind'};
  if(cp<=-220)return {skill:14,note:'Tougher reply · You’re ahead'};
  if(cp<=-90)return {skill:9,note:'Firmer reply · You’re slightly ahead'};
  return {skill:5,note:'Balanced reply · Close position'};
}
