// Sound and foliage share the same interval on the scene clock.
let gust
export function gustAt(seconds){
  const cycle=Math.floor(seconds/22)
  if(gust?.cycle!==cycle)gust={
    cycle,start:22*cycle+4+3.1*Math.sin(cycle*2.39),
    duration:4.8+.8*Math.cos(cycle*1.73),peak:.89+.11*Math.cos(4.13*cycle)
  }
  return gust
}

// A quieter second push trails the leading edge before it dies away.
export function windAt(seconds){
  const {start,duration,peak}=gustAt(seconds)
  const u=(seconds-start)/duration
  if(u<=0||u>=1)return 0
  const smooth=x=>x*x*(3-2*x)
  const attack=smooth(Math.min(1,u/.29))
  const release=smooth(Math.min(1,(1-u)/.64))
  const ripple=1-.29*Math.exp(-(((u-.48)/.091)**2))
  return peak*attack*release*ripple
}
