import type {Position} from '../../packages/shared.ts'
export function review(g:Position,i:number){
  const samples=g.times.filter((_,k)=>k%2===i)
  if(samples.length<20)return
  const mean=samples.reduce((a,b)=>a+b,0)/samples.length
  const sd=Math.sqrt(samples.reduce((a,b)=>a+(b-mean)**2,0)/samples.length)
  if(mean>600 && sd<100)return {reason:'uniform move timing',mean,sd,count:samples.length}
}
