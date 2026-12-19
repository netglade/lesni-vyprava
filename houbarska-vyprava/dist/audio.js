// One soundscape continues across camera changes and the start of a trip.
let ctx,master,wind,buf,timer,enabled=false
export function isPlaying(){
  return enabled&&ctx?.state==='running'
}
function breeze(){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  source.buffer=buf;source.loop=true
  filter.type='lowpass';filter.frequency.value=270
  const air=ctx.createGain(),leaves=ctx.createGain(),rustle=ctx.createBiquadFilter()
  rustle.type='bandpass';rustle.frequency.value=2150;rustle.Q.value=.85
  air.gain.value=.006;leaves.gain.value=0
  source.connect(filter).connect(air).connect(master)
  source.connect(rustle).connect(leaves).connect(master)
  source.start()
  wind={air,filter,leaves,last:0}
}

// Follow the rendered gust even during slow picking or a frame-rate drop.
// Smooth the audio between frames, and leave the birds and footsteps alone.
export function setWind(strength){
  if(!wind||!isPlaying()||strength===wind.last)return
  wind.last=strength
  const t=ctx.currentTime
  wind.air.gain.setTargetAtTime(.006+.091*strength,t,.075)
  wind.filter.frequency.setTargetAtTime(270+760*strength,t,.085)
  wind.leaves.gain.setTargetAtTime(.024*strength*strength,t,.06)
}
function mix(){
  clearTimeout(timer)
  // Wait for autoplay permission before allocating the soundscape or
  // scheduling birds. Wall-clock timers also run while audio is suspended.
  if(ctx.state!=='running')return
  if(!master){
    if(!enabled)return
    master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination)
    buf=ctx.createBuffer(1,ctx.sampleRate*8,ctx.sampleRate)
    const a=buf.getChannelData(0)
    for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
    breeze()
  }
  const t=ctx.currentTime
  master.gain.setTargetAtTime(enabled ? .55 : 0,t,enabled ? .35 : .035)
  if(enabled)timer=setTimeout(birds,1500)
}
export function sound(on,changed,gesture=false){
  const switching=!ctx||enabled!==on
  enabled=on
  if(!ctx){
    if(!on)return
    try{ctx=new AudioContext()}catch{return}
    ctx.onstatechange=()=>{mix();changed()}
  }
  if(on&&gesture&&ctx.state!=='running')ctx.resume().catch(()=>{})
  if(switching)mix()
}
function note(from,to,delay,duration,volume,pan=0){
  if(!master||!isPlaying())return
  const t=ctx.currentTime+delay, osc=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner()
  osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+duration)
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.018);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
  p.pan.value=pan;osc.connect(g);g.connect(p);p.connect(master);osc.start(t);osc.stop(t+duration+.01)
}
function birds(){
  if(!isPlaying())return
  const f=1380+Math.random()*1300,pan=Math.random()*1.7-.85
  for(let n=0;n<2+Math.random()*5;n++){
    const a=f*(1+Math.random()*.32)
    note(a,a*1.35,n*.15,.093,.027,pan);note(a*1.35,a*.92,n*.15+.052,.123,.02,pan)
  }
  timer=setTimeout(birds,3200+Math.random()*9200)
}
export function chime(success=true){
  const chord=success?[493.88,659.25,987.77]:[392,329.63]
  chord.forEach((f,i)=>note(f,f,i*.106,.76,.105/(i+1)))
}
export function step(){
  if(!master||!isPlaying())return
  const t=ctx.currentTime, src=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter()
  src.buffer=buf;f.type='lowpass';f.frequency.value=440+Math.random()*660
  g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.31,t+.035);g.gain.exponentialRampToValueAtTime(.001,t+.28)
  src.connect(f);f.connect(g);g.connect(master);src.start(t,Math.random()*3,.3)
  note(111,52,0,.2,.08)
}
export function slice(){
  if(!master||!isPlaying())return
  const t=ctx.currentTime
  for(const [delta,gain,frequency,duration] of [[0,.09,500,.3],[.08,.12,1910,.23],[.25,.04,3260,.14],[.52,.083,860,.29]]){
    const src=ctx.createBufferSource(),g=ctx.createGain(),band=ctx.createBiquadFilter()
    src.buffer=buf;band.type='bandpass'
    band.frequency.setValueAtTime(frequency,t+delta)
    band.frequency.exponentialRampToValueAtTime(frequency*.42,t+delta+duration)
    g.gain.setValueAtTime(.0001,t+delta);g.gain.linearRampToValueAtTime(gain,t+delta+duration*.27)
    g.gain.exponentialRampToValueAtTime(.0001,t+delta+duration)
    src.connect(band);band.connect(g);g.connect(master);src.start(t+delta,Math.random()*2,duration)
  }
}
