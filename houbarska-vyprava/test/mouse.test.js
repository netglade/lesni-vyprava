import test from 'node:test'
import assert from 'node:assert/strict'
import {lookAround,mouseLock} from '../dist/mouse.js'

test('Mouse motion follows the viewing direction and slows down when zoomed in',()=>{
  const player={yaw:0,pitch:0}
  lookAround(player,100,-100)
  assert.deepEqual(player,{yaw:.25,pitch:.25})
  player.zoom=2
  lookAround(player,-200,200)
  assert.deepEqual(player,{yaw:0,pitch:0,zoom:2})
  lookAround(player,0,5000)
  assert.equal(player.pitch,-1.47)
  lookAround(player,0,-5000)
  assert.equal(player.pitch,1.56)
})

function setup(){
  const doc=new EventTarget(),events=[]
  function change(element){
    doc.pointerLockElement=element
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  const canvas={ownerDocument:doc,requestPointerLock:()=>change(canvas)}
  doc.exitPointerLock=()=>change(null)
  const mouse=mouseLock(canvas,()=>events.push('pause'),()=>events.push('failed'))
  return {mouse,canvas,doc,events,change}
}

test('Only an external unlock pauses the game',()=>{
  const {mouse,doc,events}=setup()
  mouse.request()
  assert.ok(mouse.locked())
  mouse.release()
  assert.ok(!mouse.locked())
  mouse.request()
  doc.exitPointerLock()
  assert.deepEqual(events,['pause'])
})

test('Opening a menu during a pending lock keeps the cursor free',()=>{
  const {mouse,canvas,change,events}=setup()
  canvas.requestPointerLock=()=>{}
  mouse.request()
  mouse.release()
  change(canvas)
  assert.ok(!mouse.locked())
  assert.deepEqual(events,[])
})

test('Denied lock falls back once and a later gesture can retry',async()=>{
  const {mouse,doc,canvas,events,change}=setup()
  canvas.requestPointerLock=()=>Promise.reject(new Error('Denied'))
  mouse.request()
  await Promise.resolve()
  doc.dispatchEvent(new Event('pointerlockerror'))
  assert.deepEqual(events,['failed'])
  canvas.requestPointerLock=()=>change(canvas)
  mouse.request()
  assert.ok(mouse.locked())
})
