export type Rating = {r:number,rd:number,sigma:number}
const scale=173.7178
export function rate(p:Rating, games:{op:Rating,score:number}[],tau=.5):Rating {
  const mu=(p.r-1500)/scale, phi=p.rd/scale, a=Math.log(p.sigma**2)
  let sum=0,info=0
  for(const {op,score} of games){
    const g=1/Math.sqrt(1+3*(op.rd/scale)**2/Math.PI**2)
    const e=1/(1+Math.exp(-g*(mu-(op.r-1500)/scale)))
    sum+=g*(score-e)
    info+=g*g*e*(1-e)
  }
  if(!info)return {...p,rd:Math.min(350,scale*Math.hypot(phi,p.sigma))}
  const v=1/info, d=(v*sum)**2, b=phi**2+v
  function f(x:number){
    const t=Math.exp(x)
    return t*(d-b-t)/(2*(b+t)**2)-(x-a)/tau**2
  }
  let lo=a,hi=d>b?Math.log(d-b):a-tau
  while(f(hi)<0 && d<=b)hi-=tau
  for(let i=0;i<80 && Math.abs(hi-lo)>1e-9;i++){
    const mid=(lo+hi)/2
    if(f(mid)*f(lo)>0)lo=mid
    else hi=mid
  }
  const sigma=Math.exp((lo+hi)/4)
  const next=1/Math.sqrt(1/(phi**2+sigma**2)+info)
  return {r:1500+scale*(mu+next**2*sum),rd:Math.min(350,scale*next),sigma}
}
