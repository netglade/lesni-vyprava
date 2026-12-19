// Seconds on the scene clock. Each interval has one short, asymmetric
// gust. A quieter second push trails the leading edge before it dies away.
export function windAt(seconds){
  const cycle=Math.floor(seconds/22)
  const start=4+3.1*Math.sin(cycle*2.39)
  const duration=4.8+.8*Math.cos(cycle*1.73)
  const u=(seconds-22*cycle-start)/duration
  if(u<=0||u>=1)return 0
  const smooth=x=>x*x*(3-2*x)
  const attack=smooth(Math.min(1,u/.29))
  const release=smooth(Math.min(1,(1-u)/.64))
  const ripple=1-.29*Math.exp(-(((u-.48)/.091)**2))
  return (.89+.11*Math.cos(4.13*cycle))*attack*release*ripple
}
