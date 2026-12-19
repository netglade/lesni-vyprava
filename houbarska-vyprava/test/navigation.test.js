import test from 'node:test'
import assert from 'node:assert/strict'
import {relativeBearing} from '../dist/walk.js'
import {sign} from '../dist/ecology.js'

test('Šipka míří k rozcestníku vpřed, vpravo, vzad i vlevo podle pohledu hráče',()=>{
  const player={x:sign.x,z:sign.z+10,yaw:0}
  const angle=()=>relativeBearing(player,sign)
  assert.equal(angle(),0)
  player.yaw=-Math.PI/2
  assert.equal(angle(),Math.PI/2)
  player.yaw=Math.PI/2
  assert.equal(angle(),-Math.PI/2)
  player.yaw=Math.PI
  assert.equal(Math.abs(angle()),Math.PI)
  player.z=sign.z
  player.x=sign.x+10
  assert.ok(Math.abs(angle()-Math.PI/2)<1e-12)
})

test('Přechod přes jih zachová krátký úhel při více otáčkách',()=>{
  const player={x:0,z:0,yaw:9*Math.PI-.01}
  const target={x:-Math.sin(.01),z:Math.cos(.01)}
  assert.ok(Math.abs(relativeBearing(player,target)-.02)<1e-12)
})
