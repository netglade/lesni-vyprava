import test from 'node:test'
import assert from 'node:assert/strict'
import {FileLoader,Scene} from '../dist/vendor/three.module.min.js'
import {elevation,generate,start} from '../dist/ecology.js'
import {forestAmbience,quietForest,sound,wildlifeVoice} from '../dist/audio.js'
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
  async decodeAudioData(path){return {path,duration:5}}
  createBufferSource(){
    const played=this.played
    return node({playbackRate:param(),
      start(time,offset){if(this.buffer.path)played.push(this);this.offset=offset},
      stop(){this.stopped=true}
    })
  }
}

test('Zvuk zvěře sleduje krok, polohu i pozastavení výpravy',async t=>{
  const ctx=new Audio()
  globalThis.AudioContext=class {constructor(){return ctx}}
  t.after(()=>{sound(false);delete globalThis.AudioContext})
  const load=t.mock.method(FileLoader.prototype,'loadAsync',async path=>path)
  sound(true)
  await new Promise(resolve=>setImmediate(resolve))
  const latest=()=>ctx.played.at(-1)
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
  assert.equal(load.mock.callCount(),10)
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
