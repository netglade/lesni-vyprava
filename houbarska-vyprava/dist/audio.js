import {FileLoader} from './vendor/three.module.min.js'
import {forestClips,forestEvents} from './forest-sounds.js'
import {gustAt} from './wind.js'

// One soundscape continues across camera changes and the start of a trip.
let ctx,master,wind,buf,timer,enabled=false
const masterLevel=.55
const windLevel=.5*10**(-6/20) // Half of the released −6 dB mix
export function isPlaying(){
  return enabled&&ctx?.state==='running'
}
function stopWind(){
  if(!wind)return
  const t=ctx.currentTime
  wind.volume.gain.setTargetAtTime(0,t,.025)
  wind.source.stop(t+.15)
  wind=null
}

// The stereo take has two seconds of lead-in, the first 5.6 s gust and
// the trailing lower branches. Preserve its own dynamics and stereo image.
let retryWindAt=0
export function setWind(seconds){
  if(seconds==null||!master||!isPlaying())return stopWind()
  const t=ctx.currentTime
  const buffer=buffers.get('wind')
  if(!buffer){
    if(!buffers.has('wind')&&t>=retryWindAt){retryWindAt=t+10;loadClip('wind')}
    return
  }
  const {start,duration,peak}=gustAt(seconds)
  const rate=5.6/duration,offset=2+(seconds-start)*rate
  if(offset<0||offset>=buffer.duration)return stopWind()
  if(wind){
    // Ease back into sync on slow frames and during slow-motion picking.
    const speed=wind.source.playbackRate
    wind.position+=(t-wind.last)*speed.value
    wind.last=t
    const drift=offset-wind.position
    if(wind.start===start&&Math.abs(drift)<.6){
      // Ignore the few milliseconds between audio blocks and video frames.
      speed.value=Math.abs(drift)<.015?rate:rate*Math.max(.2,Math.min(1.1,1+drift*4))
      return
    }
    stopWind()
  }
  const source=ctx.createBufferSource(),volume=ctx.createGain()
  source.buffer=buffer
  source.playbackRate.value=rate
  source.connect(volume).connect(master)
  volume.gain.value=0
  volume.gain.setTargetAtTime(windLevel*peak/masterLevel,t,.025)
  wind={source,volume,start,position:offset,last:t}
  source.onended=()=>{if(wind?.source===source)wind=null}
  source.start(t,offset)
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
    loadClip('wind')
    if(forestRequested)preloadForestAudio()
  }
  const t=ctx.currentTime
  master.gain.setTargetAtTime(enabled ? masterLevel : 0,t,enabled ? .35 : .035)
  if(enabled)timer=setTimeout(birds,1500)
}
export function sound(on,changed,gesture=false){
  const switching=!ctx||enabled!==on
  enabled=on
  if(!on){stopWind();quietForest()}
  if(!ctx){
    if(!on)return
    try{ctx=new AudioContext()}catch{return}
    ctx.onstatechange=()=>{mix();changed()}
  }
  if(on&&gesture&&ctx.state!=='running')ctx.resume().catch(()=>{})
  if(switching)mix()
}
// Local sources stop when the player leaves or pauses the forest.
const voices=new Set()
export function quietForest(){
  for(const stop of voices)stop()
}

// Animal mixes are mono at their closest recorded distance (metres). Stride
// and climb lengths are seconds in the clip. The climb includes the leap.
// Loop points sit in quiet gaps a whole number of strides apart. Only the
// ground run repeats, after the landing and before the recorded fade-out.
const clips={
  ...forestClips,
  deer:{near:10.285,stride:2.4302/5,loopStart:.723228,loopEnd:3.153428},
  hare:{near:10.555,stride:2.56846/8,loopStart:.536166,loopEnd:3.104626},
  'squirrel-up':{near:8.237,stride:1.02815/5,climb:2.16557},
  'squirrel-down':{near:8.237,stride:1.02815/5,climb:2.46478,loopStart:2.8271,loopEnd:3.85525},
  blackbird:{near:8.623},
  jay:{near:10.791}
}
export const leafBrushes=['sapling-a','sapling','sapling-c','sapling-d']
export const needleBrushes=['spruce-a','spruce-b','spruce-c','spruce-d']
const recordings=['step-path','step-leaves','step-needles','step-moss','step-mud',
  'twig-a','twig-b','brush',...leafBrushes,...needleBrushes,'harvest','midges']
let forestRequested=false
export function preloadForestAudio(){
  forestRequested=true
  if(master)for(const name of [...Object.keys(clips),...recordings])loadClip(name)
}
const buffers=new Map()
async function loadClip(name){
  if(buffers.has(name))return
  buffers.set(name,null)
  try{
    const data=await new FileLoader().setResponseType('arraybuffer').loadAsync('./art/'+name+'.mp3')
    buffers.set(name,await ctx.decodeAudioData(data))
  }catch{
    // Audio is optional. Retry a failed download at the next encounter.
    buffers.delete(name)
  }
}

// Stereo recordings already include the master level. Play only the requested
// part, with short ramps at edit points and on interruption by a menu or mute.
export function playRecording(name,{offset=0,duration,rate=1,spatial=false,balance=0,gain=1}={}){
  if(!master||!isPlaying())return
  const buffer=buffers.get(name)
  if(!buffer){loadClip(name);return}
  if(offset>=buffer.duration)return
  const source=ctx.createBufferSource(),volume=ctx.createGain(),t=ctx.currentTime
  source.buffer=buffer
  source.playbackRate.value=rate
  const pan=spatial||balance?ctx.createStereoPanner():null
  source.connect(volume)
  if(pan){
    pan.pan.value=balance
    volume.connect(pan).connect(master)
  }
  else volume.connect(master)
  volume.gain.value=0
  if(!spatial)volume.gain.setTargetAtTime(gain/masterLevel,t,.003)
  function stop(){
    if(!voices.delete(stop))return
    const now=ctx.currentTime
    volume.gain.setTargetAtTime(0,now,.006)
    source.stop(now+.035)
  }
  voices.add(stop)
  source.onended=()=>voices.delete(stop)
  if(duration)volume.gain.setTargetAtTime(0,t+duration/rate-.018,.004)
  source.start(t,offset,duration)
  return {source,volume,pan,stop,active:()=>voices.has(stop)}
}

export function harvestVoice(duration,rate){
  // The take has 220 ms of lead-in. Reduced motion keeps the centre of
  // the single cut at normal pitch instead of speeding up the whole take.
  const start=.22+Math.max(0,3.27-duration)*.5205
  let clip,last,position
  function follow(progress){
    if(!isPlaying()||progress>=1)return
    const target=start+progress*duration,now=ctx.currentTime
    if(!clip?.active()){
      clip=playRecording('harvest',{offset:target,rate})
      position=target
    }else{
      // Animation time is capped on slow frames. Steer the same take back
      // into sync without restarting a cut or repeating part of the stroke.
      const speed=clip.source.playbackRate
      position+=(now-last)*speed.value
      speed.value=Math.max(.15*rate,Math.min(1.05*rate,rate+(target-position)*6))
    }
    last=now
  }
  return {follow,stop:()=>clip?.stop()}
}

export function forestAmbience(world,rand){
  const next=forestEvents(world,rand)
  let active
  function stop(){
    if(!active)return
    const t=ctx.currentTime
    active.volume.gain.setTargetAtTime(0,t,.012)
    active.source.stop(t+.075)
    active=null
    voices.delete(stop)
  }
  function move(player,time,wind,paused=false){
    if(paused||player.photo||!master||!isPlaying())return stop()
    const t=ctx.currentTime
    if(!active){
      const point=next(player,time,wind)
      if(!point)return
      const clip=clips[point.name],buffer=buffers.get(point.name)
      if(!buffer){loadClip(point.name);return}
      const source=ctx.createBufferSource(),volume=ctx.createGain(),pan=ctx.createStereoPanner()
      source.buffer=buffer
      volume.gain.value=0
      source.connect(volume).connect(pan).connect(master)
      source.onended=()=>{
        if(active?.source===source){active=null;voices.delete(stop)}
      }
      active={source,volume,pan,point,clip}
      voices.add(stop)
      source.start(t)
    }
    const {point,clip,pan,volume}=active
    const dx=point.x-player.x,dz=point.z-player.z
    const d=Math.max(.1,Math.hypot(dx,dz,point.y-player.y))
    const right=(dx*Math.cos(player.yaw)+dz*Math.sin(player.yaw))/d
    pan.pan.setTargetAtTime(.55*(right-clip.side),t,.045)
    // These stereo mixes include the game's master gain. Never exceed the
    // approved level, even if the player walks right up to the tree.
    volume.gain.setTargetAtTime(Math.min(1,clip.near/d)**1.62/masterLevel,t,.04)
  }
  return {move,stop}
}

export function wildlifeVoice(name,{run,climb,pace},strides){
  const key=climb?(climb.down?'squirrel-down':'squirrel-up'):name
  const clip=clips[key]
  const {loopStart,loopEnd}=clip
  if(isPlaying())loadClip(key)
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
    const buffer=buffers.get(key)
    if(!master||!isPlaying()||!buffer)return stop()
    const t=ctx.currentTime,time=elapsed/pace
    let offset=Math.min(time,change)*first+Math.max(0,time-change)*second
    if(!loopEnd&&offset>=buffer.duration)return stop()
    // Resume at the visible pose after a pause, a late decode or a long frame.
    if(source&&Math.abs(t-time-origin)>.08)stop()
    const dx=point.x-player.x,dz=point.z-player.z
    const d=Math.max(.01,Math.hypot(dx,dz,point.y-player.y))
    const right=(dx*Math.cos(player.yaw)+dz*Math.sin(player.yaw))/d
    const balance=2/Math.PI*Math.asin(.76*right)
    if(!source){
      origin=t-time
      source=ctx.createBufferSource();source.buffer=buffer
      if(loopEnd){
        source.loop=true
        source.loopStart=loopStart;source.loopEnd=loopEnd
        if(offset>=loopEnd)offset=loopStart+(offset-loopStart)%(loopEnd-loopStart)
      }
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

// The swarm separates 1.64 s into the stereo take. The quiet approach
// can finish on its own, but the close passes wait for the visible scatter.
export function swarmVoice({alert,duration}){
  const split=1.64
  let clip,approached=false,scattered=false
  function stop(){
    clip?.stop()
    clip=null
    approached=scattered=false
  }
  function follow(player,point,age){
    if(player.photo||!isPlaying())return stop()
    const dx=point.x-player.x,dz=point.z-player.z,d=Math.hypot(dx,dz)
    if(age<duration){
      approached=true
      if(!scattered||!clip?.active()){
        clip?.stop()
        clip=playRecording('midges',{offset:split+age,spatial:true})
        scattered=true
      }
    }else if(!approached&&d>alert){
      const lead=Math.min(split,(d-alert)/2.56)
      if(lead<.04)return
      clip=playRecording('midges',{offset:split-lead,duration:lead,spatial:true})
      approached=!!clip
    }else scattered=false
    if(!clip?.active())return
    const t=ctx.currentTime,right=dx*Math.cos(player.yaw)+dz*Math.sin(player.yaw)
    clip.pan.pan.setTargetAtTime(.53*right/Math.max(.5,d),t,.045)
    clip.volume.gain.setTargetAtTime(Math.min(1,1.35/Math.max(.1,d))**1.45/masterLevel,t,.035)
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
