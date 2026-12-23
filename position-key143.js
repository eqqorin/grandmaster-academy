// Keys cover piece placement, side, castling rights and legally usable en passant.
// Two independent integer checksums for indexing chess positions. Move counters are irrelevant.
export const shards=128, stride=12;
export function positionKey(epd){
  let a=0x811c9dc5,b=0x1f123bb5,spaces=0;
  for(let i=0;i<epd.length;i++){
    const c=epd.charCodeAt(i);
    if(c===32&&++spaces===4)break;
    a=Math.imul(a^c,16777619);
    b=Math.imul((b^(b>>>15))+c,0x45d9f3b);
  }
  return [a>>>0,b>>>0];
}
export const part=([a,b])=>(a^b) & (shards-1);
const sq=i=>'abcdefgh'[i%8]+(1+(i>>3));
export function moveText(code){
  if(code===0)return '';
  if((code>>12)>4)throw Error('Invalid move encoding.');
  return sq(code&63)+sq(code>>6&63)+(' nbrq'[code>>12].trim());
}
export function lookup(bytes,key){
  const v=new DataView(bytes),matches=[];
  if(v.byteLength%stride||!v.byteLength)throw Error('Position file is incomplete.');
  for(let i=0;i<v.byteLength;i+=stride){
    if(v.getUint32(i,true)!==key[0]||v.getUint32(i+4,true)!==key[1])continue;
    const entry=v.getUint32(i+8,true);
    matches.push({id:entry&131071,move:moveText(entry>>>17)});
  }
  return matches;
}
