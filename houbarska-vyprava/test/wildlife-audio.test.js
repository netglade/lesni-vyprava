import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync} from 'node:fs'
import {FileLoader,Scene} from '../dist/vendor/three.module.min.js'
import {elevation,generate,start} from '../dist/ecology.js'
import {forestAmbience,preloadForestAudio,harvestVoice,quietForest,setWind,sound,swarmVoice,wildlifeVoice} from '../dist/audio.js'
import {gustAt} from '../dist/wind.js'
import {footsteps,footing,saplingBrush} from '../dist/footsteps.js'
import {coniferRadius} from '../dist/regrowth.js'
import {forestEvents} from '../dist/forest-sounds.js'
import {wildlife} from '../dist/wildlife.js'

// Keep the game clock and the audio clock independently controllable.
const param=()=>({
  setTargetAtTime(value){this.value=value},
  setValueAtTime(value,time){this.change={value,time}}
})
const node=props=>({...props,connect(next){this.next=next;return next}})
class Audio {
  state='running'
  currentTime=0
  sampleRate=44100
  played=[]
  createGain(){return node({gain:param()})}
  createStereoPanner(){return node({pan:param()})}
  createBiquadFilter(){return node({frequency:param(),Q:param()})}
  createBuffer(){return {getChannelData:()=>new Float32Array(1)}}
  async decodeAudioData(path){return {path,duration:path==='./art/wind.mp3'?10:5}}
  createBufferSource(){
    const played=this.played
    return node({playbackRate:param(),
      start(time,offset,duration){if(this.buffer.path)played.push(this);this.offset=offset;this.duration=duration},
      stop(){this.stopped=true}
    })
  }
}

const ctx=new Audio(),latest=()=>ctx.played.at(-1)
let load
test.before(async()=>{
  globalThis.AudioContext=class {constructor(){return ctx}}
  load=test.mock.method(FileLoader.prototype,'loadAsync',async path=>path)
  sound(true)
  assert.deepEqual(load.mock.calls.map(call=>call.arguments[0]),['./art/wind.mp3'])
  preloadForestAudio()
  await new Promise(resolve=>setImmediate(resolve))
})
test.beforeEach(()=>{ctx.played=[];ctx.currentTime=0;sound(true)})
test.afterEach(()=>sound(false))
test.after(()=>{
  delete globalThis.AudioContext
  load.mock.restore()
})

test('Vítr sleduje koruny i po pauze a mezi poryvy se neopakuje',()=>{
  setWind(1)
  assert.equal(ctx.played.length,0)
  setWind(5.87)
  const first=latest()
  assert.equal(first.buffer.path,'./art/wind.mp3')
  assert.ok(Math.abs(first.offset-3.87)<1e-6)
  assert.equal(first.playbackRate.value,1)
  const fullGust=first.next.gain.value*.55
  assert.ok(Math.abs(fullGust/10**(-6/20)-.5)<1e-6)
  assert.ok(!first.loop)
  quietForest() // The title keeps the wind while silencing local sounds.
  ctx.currentTime=.1
  setWind(5.97)
  assert.equal(ctx.played.length,1)
  assert.ok(!first.stopped)
  setWind(null)
  assert.ok(first.stopped)
  ctx.currentTime+=10
  setWind(5.97)
  const resumed=latest()
  assert.notEqual(resumed,first)
  assert.ok(Math.abs(resumed.offset-3.97)<1e-6)
  first.onended()
  ctx.currentTime+=.12
  setWind(6.01)
  assert.equal(latest(),resumed)
  assert.ok(resumed.playbackRate.value<1)
  setWind(15)
  assert.ok(resumed.stopped)
  assert.equal(ctx.played.length,2)
  const {start,duration,peak}=gustAt(28)
  setWind(start+duration/2)
  assert.ok(Math.abs(latest().offset-4.8)<1e-6)
  assert.equal(latest().playbackRate.value,5.6/duration)
  assert.ok(Math.abs(latest().next.gain.value*.55-fullGust*peak)<1e-6)
  sound(false)
  assert.ok(latest().stopped)
  setWind(start+duration/2)
  assert.equal(ctx.played.length,3)
})

test('Zvuk zvěře sleduje krok, polohu i pozastavení výpravy',()=>{
  const p={...start,yaw:-.065,y:elevation(start.x,start.z)+1.32}
  const scene=new Scene(),animals=wildlife(scene,generate(490123,9),{})
  for(const [kind,stride,period] of [['deer',3.14,2.4302/5],['hare',1.76,2.56846/8]]){
    const duration=animals.preview(kind,p,0)
    const model=scene.children[0].children.find(m=>m.visible)
    const from=model.position.clone(),source=latest()
    assert.equal(source.buffer.path,'./art/'+kind+'.mp3')
    for(let i=1;i<=40;i++){
      ctx.currentTime+=duration/40
      animals.move(p,i*duration/40)
    }
    const steps=Math.round(Math.hypot(model.position.x-from.x,model.position.z-from.z)/stride)
    assert.ok(Math.abs(source.playbackRate.value*duration-steps*period)<1e-6)
    assert.equal(latest(),source)
    animals.move({...p,photo:true},duration+.01)
    assert.ok(source.stopped)
    ctx.currentTime+=2
    animals.move(p,duration+.03)
    assert.ok(Math.abs(latest().offset-(duration+.02)*source.playbackRate.value)<1e-6)
    animals.move(p,duration+.04,true)
    assert.ok(latest().stopped)
  }
  animals.dispose()

  // Follow each animal well beyond the length of the recording, pause in
  // mid-stride and then let it leave the map.
  for(const [kind,seed,period,count] of [
    ['deer',490123,2.4302/5,5],['hare',490123,2.56846/8,8],['squirrel',5563,1.02815/5,5]
  ]){
    const forest=new Scene(),fauna=wildlife(forest,generate(seed,9),{})
    assert.ok(fauna.preview(kind,p,0))
    const model=forest.children[0].children.find(m=>m.visible)
    const src=latest()
    const switchTime=src.playbackRate.change?.time-ctx.currentTime
    assert.equal(src.loop,true)
    assert.ok(Math.abs(src.loopEnd-src.loopStart-count*period)<1e-6)
    if(kind==='squirrel')assert.ok(src.loopStart>2.46478+period)
    const advance=i=>{ctx.currentTime+=.1;fauna.move(p,i/10)}
    for(let i=1;i<=70;i++)advance(i)
    assert.ok(model.visible&&!src.stopped)
    assert.equal(latest(),src)
    quietForest()
    ctx.currentTime+=10
    advance(71)
    const resumed=latest()
    assert.ok(src.stopped&&resumed!==src)
    assert.ok(resumed.offset>=src.loopStart&&resumed.offset<src.loopEnd)
    const offset=kind==='squirrel'?2.46478+(7.1-switchTime)*resumed.playbackRate.value:7.1*src.playbackRate.value
    const cycles=(offset-resumed.offset)/(src.loopEnd-src.loopStart)
    assert.ok(Math.abs(cycles-Math.round(cycles))<1e-5)
    for(let i=72;model.visible&&i<400;i++){
      assert.equal(latest(),resumed)
      assert.ok(!resumed.stopped)
      advance(i)
    }
    assert.ok(!model.visible&&resumed.stopped)
    fauna.dispose()
  }

  const listener={x:0,y:0,z:0,yaw:0}
  for(const down of [true,false]){
    const voice=wildlifeVoice('squirrel',{pace:1.15,run:1.1,climb:{duration:2.7,down}},5)
    voice.follow(listener,{x:8,y:0,z:0},0)
    const src=latest(),rate=src.playbackRate
    assert.equal(src.buffer.path,'./art/squirrel-'+(down?'down':'up')+'.mp3')
    assert.equal(!!src.loop,down)
    assert.equal(rate.change.time,ctx.currentTime+(down?2.7:1.1)/1.15)
    quietForest()
    assert.ok(src.stopped)
    voice.follow(listener,{x:8,y:0,z:0},3)
    assert.equal(latest().playbackRate.value,rate.change.value)
    const boundary=down?2.46478:1.02815
    assert.ok(Math.abs(latest().offset-boundary-(3-(down?2.7:1.1))/1.15*rate.change.value)<1e-6)
    voice.stop()
  }
  for(const name of ['blackbird','jay']){
    const voice=wildlifeVoice(name,{run:2,pace:1},0)
    voice.follow(listener,{x:8,y:0,z:0},0)
    const src=latest(),volume=src.next,pan=volume.next.pan
    assert.equal(src.buffer.path,'./art/'+name+'.mp3')
    assert.ok(!src.loop)
    assert.equal(src.playbackRate.value,1)
    assert.ok(pan.value>0)
    assert.equal(volume.gain.value,1)
    ctx.currentTime+=.02
    voice.follow({...listener,yaw:Math.PI},{x:20,y:0,z:0},.02)
    assert.ok(pan.value<0&&volume.gain.value<.5)
    sound(false)
    assert.ok(src.stopped)
    voice.follow(listener,{x:8,y:0,z:0},.04)
    assert.equal(latest(),src)
    sound(true)
  }
  const forest=forestAmbience({trees:[{x:2,y:0,z:0,h:18,type:'smrk'}]},()=>0)
  forest.move(listener,4,.4)
  const tree=latest()
  assert.equal(tree.buffer.path,'./art/creak.mp3')
  const volume=tree.next,pan=volume.next.pan
  assert.ok(pan.value>0)
  assert.equal(volume.gain.value*.55,1)
  forest.move({...listener,x:20},5,.75)
  assert.ok(pan.value<0&&volume.gain.value*.55<.5)
  quietForest()
  assert.ok(tree.stopped)
  forest.move(listener,13,0)
  const rain=latest()
  assert.equal(rain.buffer.path,'./art/drops.mp3')
  tree.onended()
  forest.move({...listener,photo:true},14,0)
  assert.ok(rain.stopped)
  forest.move(listener,23,0)
  assert.equal(latest().buffer.path,'./art/cone.mp3')
  forest.move(listener,24,0,true)
  assert.ok(latest().stopped)
  const files=readdirSync(new URL('../dist/art/',import.meta.url)).filter(f=>f.endsWith('.mp3'))
  assert.deepEqual(load.mock.calls.map(c=>c.arguments[0]).sort(),files.map(f=>'./art/'+f).sort())
})

function footingSamples(world){
  const points={}
  for(let x=-12;x<=12;x++)for(let z=-12;z<=12;z++)points[footing(world,x,z)]={x,z}
  return points
}

test('Došlapy odpovídají ušlé vzdálenosti, povrchu i kontaktu s podrostem',()=>{
  const world=generate(661,9),points=footingSamples(world)
  const walk=footsteps(world,()=>({gap:1}),()=>0)
  for(const ground of ['path','leaves','mud','moss','needles']){
    const before=ctx.played.length
    for(let i=0;i<9;i++)walk(points[ground],.1)
    assert.equal(ctx.played.length,before)
    walk(points[ground],.041)
    assert.equal(latest().buffer.path,'./art/step-'+ground+'.mp3')
    assert.equal(latest().duration,.94/2.56)
  }
  const trail=footsteps(world,()=>({gap:0}),()=>0)
  ctx.played=[]
  for(let i=0;i<10;i++)trail(points.leaves,.94)
  const paths=ctx.played.map(p=>p.buffer.path)
  assert.ok(!paths.some(k=>k.includes('twig')))
  assert.equal(paths.filter(k=>k.includes('brush')).length,2)
  const steps=ctx.played.filter(p=>p.buffer.path.includes('step-'))
  assert.equal(steps.length,10)
  assert.equal(new Set(steps.map(p=>p.offset)).size,8)
  quietForest()
  assert.ok(ctx.played.every(p=>p.stopped))
  const n=ctx.played.length
  walk({...start,photo:true},.94)
  sound(false);trail(points.leaves,.94)
  assert.equal(ctx.played.length,n)
})

test('Listnáč zašustí jen jednou při průchodu a na straně dotyku',()=>{
  const brush=saplingBrush({saplings:[{x:0,z:0,s:1}],conifers:[]})
  const pass=(player,speed=2.56)=>brush(player,0,-1,speed)
  const left={x:.31,z:.49,yaw:0},edge={...left,z:.68},outside={...left,z:.92}
  pass({...left,photo:true})
  pass(left,0)
  pass(edge)
  assert.equal(ctx.played.length,0)
  pass(left)
  assert.equal(latest().buffer.path,'./art/sapling.mp3')
  assert.ok(Math.abs(latest().next.gain.value*.55-1)<1e-6)
  assert.equal(latest().next.next.pan,undefined)
  pass(edge)
  pass(left)
  assert.equal(ctx.played.length,1)
  pass(outside)
  pass({...left,yaw:Math.PI})
  assert.equal(ctx.played.length,2)
  assert.ok(latest().next.next.pan.value>.7)
  quietForest()
  assert.ok(ctx.played.every(p=>p.stopped))
  pass(outside)
  sound(false)
  pass(left)
  sound(true)
  pass(left)
  assert.equal(ctx.played.length,2)
})

test('Síla otření závisí na výšce i hloubce průchodu, i při chůzi bokem',()=>{
  for(const needles of [false,true]){
    const names=needles?['spruce-a','spruce-b','spruce-c','spruce-d']:['sapling-a','sapling','sapling-c','sapling-d']
    function cross(s,edge,speed=2.56){
      const tree={x:0,z:0,s},r=needles?.20+.90*coniferRadius(0,0,s):.29+.39*s
      const brush=saplingBrush({saplings:needles?[]:[tree],conifers:needles?[tree]:[]})
      const before=ctx.played.length
      for(let x=-2;x<=2;x+=speed/60)brush({x,z:r*edge,yaw:Math.PI/2},1,0,speed)
      const hits=ctx.played.slice(before)
      assert.equal(hits.length,edge>=1?0:1)
      return hits[0]
    }
    cross(3,1.02)
    for(const [i,edge] of [.87,.63,.36,.1].entries()){
      const hit=cross(3,edge)
      assert.equal(hit.buffer.path,'./art/'+names[i]+'.mp3')
      assert.ok(hit.offset>=0&&hit.offset<.3)
      if(i===0){
        assert.ok(hit.next.gain.value*.55<.9)
        if(needles)assert.ok(hit.next.next.pan.value<-.7)
      }
    }
    // At the same relative depth a seedling gives way more quietly.
    for(const speed of [1.38,4.6]){
      assert.equal(cross(.52,.1,speed).buffer.path,'./art/'+names[1]+'.mp3')
      assert.equal(cross(3,.1,speed).buffer.path,'./art/'+names[3]+'.mp3')
    }
  }
})

test('Když se běžec na okraji koruny stočí stranou, jen zavadí o listy',()=>{
  const brush=saplingBrush({saplings:[{x:0,z:0,s:1.86}],conifers:[]})
  brush({x:0,z:.99,yaw:0},0,-1,4.6)
  assert.equal(ctx.played.length,0)
  brush({x:.07,z:.99,yaw:0},1,0,4.6)
  assert.equal(latest().buffer.path,'./art/sapling-a.mp3')
})

test('Dvě překrývající se koruny se ozvou každá jednou a při návratu znovu',()=>{
  const brush=saplingBrush({saplings:[{x:0,z:0,s:1.4}],conifers:[{x:.08,z:-1,s:1.8}]})
  for(const sign of [-1,1]){
    for(let i=0;i<=100;i++)brush({x:.3,z:-.5+sign*(i-50)*.05,yaw:0},0,sign,2.56)
  }
  assert.deepEqual(ctx.played.map(p=>p.buffer.path.split('/').pop().split(/[-.]/)[0]),
    ['sapling','spruce','spruce','sapling'])
})

test('Větvičky praskají po 30–80 došlapech a pak po 70–190 krocích v listí nebo jehličí',()=>{
  const world=generate(661,9),points=footingSamples(world)
  for(const [roll,first,gap] of [[0,30,70],[.5,55,130],[.999,80,190]]){
    const draws=[roll,0,roll,.9,roll]
    const walk=footsteps(world,()=>({gap:1}),()=>draws.shift())
    ctx.played=[]
    const snaps=()=>ctx.played.map(p=>p.buffer.path).filter(path=>path.includes('twig'))
    for(let i=1;i<first;i++)walk(points.leaves,.94)
    for(const surface of ['path','mud','moss'])walk(points[surface],.94)
    assert.deepEqual(snaps(),[])
    walk(points.needles,.94)
    assert.equal(latest().buffer.path,'./art/twig-a.mp3')
    for(let i=1;i<gap;i++)walk(points.needles,.94)
    assert.deepEqual(snaps(),['./art/twig-a.mp3'])
    walk(points.leaves,.94)
    assert.deepEqual(snaps(),['./art/twig-a.mp3','./art/twig-b.mp3'])
    quietForest()
  }
})

test('Při sběru projde čepel třeněm jednou i ve zpomaleném režimu',()=>{
  for(const [duration,rate] of [[3.27,1],[3.27,1/3],[.35,1]]){
    const voice=harvestVoice(duration,rate)
    ctx.played=[]
    voice.follow(0)
    const src=latest()
    assert.equal(src.buffer.path,'./art/harvest.mp3')
    assert.ok(Math.abs(src.offset+.5205*duration-(.22+.5205*3.27))<1e-6)
    for(let i=1;i<=80;i++){
      ctx.currentTime+=duration/(80*rate)
      voice.follow(i/80)
      assert.ok(Math.abs(src.playbackRate.value-rate)<1e-6)
    }
    assert.equal(ctx.played.length,1)
    voice.stop()
    assert.ok(src.stopped)
  }
})

test('Roj se rozletí při průchodu, po fotce naváže a u paseky je za tepla slyšet cvrček',()=>{
  const swarm=swarmVoice({alert:1.12,duration:3.2}),point={x:0,z:0},p={x:.8,z:0,yaw:0}
  swarm.follow({...p,x:3},point,100)
  const approach=latest()
  assert.equal(approach.buffer.path,'./art/midges.mp3')
  assert.ok(Math.abs(approach.offset+approach.duration-1.64)<1e-6)
  swarm.follow(p,point,0)
  const scatter=latest()
  assert.ok(approach.stopped)
  assert.equal(scatter.offset,1.64)
  assert.ok(scatter.next.next.pan.value<0)
  swarm.follow({...p,x:-.8},point,.25)
  assert.equal(latest(),scatter)
  assert.ok(scatter.next.next.pan.value>0)
  swarm.follow({...p,photo:true},point,.25)
  assert.ok(scatter.stopped)
  swarm.follow(p,point,.25)
  assert.equal(latest().offset,1.64+.25)
  const resumed=latest()
  resumed.onended()
  swarm.follow({...p,x:3},point,3.3)
  assert.equal(latest(),resumed)
  swarm.stop()
  const edge={x:0,z:0},summer=forestEvents({trees:[],month:7},()=>0)
  assert.equal(summer(start,4,0),undefined)
  assert.equal(summer(edge,10,0).name,'cricket')
  assert.equal(summer(edge,25,0),undefined)
  assert.equal(forestEvents({trees:[],month:11},()=>0)(edge,10,0),undefined)
})

test('Ruchy lesa respektují poryvy větru, vlhkost, druh stromu a odstup mezi zvuky',()=>{
  const p={x:0,z:0}
  const tree=(x,type='buk')=>({x,y:0,z:0,h:15,type})
  const dry=forestEvents({trees:[tree(-4)]},()=>0)
  assert.equal(dry(p,3,0),undefined)
  assert.equal(dry(p,4,.35).name,'creak')
  assert.equal(dry(p,60,.8),undefined)
  assert.equal(dry(p,61,0),undefined)
  assert.equal(dry(p,62,.4).name,'creak')
  const wet=forestEvents({trees:[tree(2),tree(-4,'borovice'),tree(33),tree(45)]},()=>0)
  assert.equal(wet(p,9,0).name,'drops')
  assert.equal(wet(p,16,0),undefined)
  assert.deepEqual(wet(p,17,0),{name:'cone',x:-4,y:.1,z:0})
  const first=wet(p,30,0)
  assert.equal(first.name,'woodpecker')
  assert.equal(first.x,45)
  assert.equal(wet(p,50,0).name,'drops')
  assert.equal(wet(p,90,0).name,'cone')
  assert.equal(wet(p,100,0).name,'drops')
  assert.deepEqual(wet({x:1,z:0},135,0),first)
})
