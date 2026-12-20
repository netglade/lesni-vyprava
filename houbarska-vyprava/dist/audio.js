import {FileLoader} from './vendor/three.module.min.js'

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
    for(const name of Object.keys(passes))loadPass(name)
  }
  const t=ctx.currentTime
  master.gain.setTargetAtTime(enabled ? .55 : 0,t,enabled ? .35 : .035)
  if(enabled)timer=setTimeout(birds,1500)
}
export function sound(on,changed,gesture=false){
  const switching=!ctx||enabled!==on
  enabled=on
  if(!on)quietAnimals()
  if(!ctx){
    if(!on)return
    try{ctx=new AudioContext()}catch{return}
    ctx.onstatechange=()=>{mix();changed()}
  }
  if(on&&gesture&&ctx.state!=='running')ctx.resume().catch(()=>{})
  if(switching)mix()
}
// One local voice per audible animal. Its source follows the moving model,
// including while a bee crosses between two flower patches in stereo.
const voices=new Set()
export function quietAnimals(){
  for(const stop of voices)stop()
}

// Mono mixes at their closest recorded distance (metres). Stride and climb
// lengths are seconds in the clip, including the squirrel's leap with the climb.
const passes={
  deer:{near:10.285,stride:2.4302/5},
  hare:{near:10.555,stride:2.56846/8},
  'squirrel-up':{near:8.237,stride:1.02815/5,climb:2.16557},
  'squirrel-down':{near:8.237,stride:1.02815/5,climb:2.46478},
  blackbird:{near:8.623},
  jay:{near:10.791}
}
async function loadPass(name){
  const clip=passes[name]
  if(clip.buffer||clip.loading)return
  clip.loading=true
  try{
    const data=await new FileLoader().setResponseType('arraybuffer').loadAsync('./art/'+name+'.mp3')
    clip.buffer=await ctx.decodeAudioData(data)
  }catch{
    // Audio is optional. Retry a failed download at the next encounter.
  }finally{clip.loading=false}
}

export function wildlifeVoice(name,{run,climb,pace},strides){
  const key=climb?(climb.down?'squirrel-down':'squirrel-up'):name
  const clip=passes[key]
  if(isPlaying())loadPass(key)
  // The birds beat their wings at a fixed frequency. Keep their calls at
  // natural pitch. Ground contacts follow the same whole strides as the pose.
  const runRate=clip.stride?clip.stride*strides*pace/run:1
  const climbRate=climb?clip.climb*pace/climb.duration:1
  const first=climb?.down?climbRate:runRate,second=climb?.down?runRate:climbRate
  const change=climb?(climb.down?climb.duration:run)/pace:Infinity
  let source,volume,pan,origin
  function stop(){
    if(!source)return
    const t=ctx.currentTime
    volume.gain.setTargetAtTime(0,t,.008)
    source.stop(t+.045)
    source=volume=pan=null
    voices.delete(stop)
  }
  function follow(player,point,elapsed){
    if(!master||!isPlaying()||!clip.buffer)return stop()
    const t=ctx.currentTime,time=elapsed/pace
    const offset=Math.min(time,change)*first+Math.max(0,time-change)*second
    if(offset>=clip.buffer.duration)return stop()
    // Resume at the visible pose after a pause, a late decode or a long frame.
    if(source&&Math.abs(t-time-origin)>.08)stop()
    const dx=point.x-player.x,dz=point.z-player.z
    const d=Math.max(.01,Math.hypot(dx,dz,point.y-player.y))
    const right=(dx*Math.cos(player.yaw)+dz*Math.sin(player.yaw))/d
    const balance=2/Math.PI*Math.asin(.76*right)
    if(!source){
      origin=t-time
      source=ctx.createBufferSource();source.buffer=clip.buffer
      source.playbackRate.value=time<change?first:second
      if(climb&&time<change)source.playbackRate.setValueAtTime(second,origin+change)
      volume=ctx.createGain();volume.gain.value=0
      pan=ctx.createStereoPanner();pan.pan.value=balance
      source.connect(volume).connect(pan).connect(master)
      source.start(t,offset)
      voices.add(stop)
    }
    volume.gain.setTargetAtTime(Math.min(1,clip.near/d)**1.62,t,.018)
    pan.pan.setTargetAtTime(balance,t,.022)
  }
  return {follow,stop}
}

export function insectVoice(kind){
  const bee=kind==='bee',reach=bee?5.8:2.55
  let volume,pan,buzz,next=0
  function stop(){
    if(!volume)return
    const t=ctx.currentTime
    volume.gain.setTargetAtTime(0,t,.024)
    buzz?.stop(t+.14)
    volume=pan=buzz=null
    voices.delete(stop)
  }
  function start(t){
    volume=ctx.createGain();volume.gain.value=0
    pan=ctx.createStereoPanner()
    volume.connect(pan).connect(master)
    voices.add(stop)
    if(bee){
      buzz=ctx.createOscillator()
      const partials=new Float32Array([0,1,.54,.32,.16,.12,.08,.04,.025])
      buzz.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length),partials))
      buzz.frequency.value=158
      buzz.connect(volume);buzz.start(t)
    }else next=t
  }
  function rustle(t){
    for(let i=0;i<3;i++){
      const src=ctx.createBufferSource(),band=ctx.createBiquadFilter(),g=ctx.createGain()
      const at=t+i*(.044+.027*Math.random()),end=at+.052+.054*Math.random()
      src.buffer=buf;band.type='bandpass'
      band.frequency.value=1750+Math.random()*2400
      g.gain.setValueAtTime(0,at)
      g.gain.linearRampToValueAtTime(.043/(1+.53*i),at+.013)
      g.gain.exponentialRampToValueAtTime(.0001,end)
      src.connect(band).connect(g).connect(volume)
      src.start(at,Math.random()*4,end-at)
    }
    next=t+.63+1.32*Math.random()
  }
  function follow(player,point,activity){
    if(!master||!isPlaying()||!activity)return stop()
    const dx=point.x-player.x,dz=point.z-player.z
    const d=Math.hypot(dx,dz,point.y-player.y)
    if(d>=reach)return stop()
    const t=ctx.currentTime
    if(!volume)start(t)
    const right=dx*Math.cos(player.yaw)+dz*Math.sin(player.yaw)
    pan.pan.setTargetAtTime(right/Math.max(.35,Math.hypot(dx,dz)),t,.048)
    const level=(1-d/reach)/(1+.46*d)
    if(bee){
      buzz.frequency.setTargetAtTime(147+24*activity+5*Math.sin(t*9)+3*Math.sin(t*21),t,.038)
      volume.gain.setTargetAtTime(.053*activity*level*(1+.09*Math.sin(t*33)),t,.047)
    }else{
      volume.gain.setTargetAtTime(level,t,.04)
      if(t>=next)rustle(t)
    }
  }
  return {follow,stop}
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
