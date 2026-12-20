import test from 'node:test'
import assert from 'node:assert/strict'
import {FileLoader,Scene} from '../dist/vendor/three.module.min.js'
import {elevation,generate,start} from '../dist/ecology.js'
import {quietAnimals,sound,wildlifeVoice} from '../dist/audio.js'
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
      start(time,offset){if(!this.loop)played.push(this);this.offset=offset},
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

  const listener={x:0,y:0,z:0,yaw:0}
  for(const down of [true,false]){
    const voice=wildlifeVoice('squirrel',{pace:1.15,run:1.1,climb:{duration:2.7,down}},5)
    voice.follow(listener,{x:8,y:0,z:0},0)
    const src=latest(),rate=src.playbackRate
    assert.equal(src.buffer.path,'./art/squirrel-'+(down?'down':'up')+'.mp3')
    assert.equal(rate.change.time,ctx.currentTime+(down?2.7:1.1)/1.15)
    quietAnimals()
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
  assert.equal(load.mock.callCount(),6)
})
