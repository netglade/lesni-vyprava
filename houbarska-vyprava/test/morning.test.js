import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,Scene} from '../dist/vendor/three.module.min.js'
import {elevation} from '../dist/ecology.js'
import {direction} from '../dist/sunlight.js'
import {closeShadows} from '../dist/harvest.js'
import {morningAir,adaptExposure} from '../dist/lens.js'

test('Záře sleduje břízy, přízemní opar kopíruje terén a vlhký žleb',()=>{
  const map=morningAir([{type:'briza',x:10.5,z:8.5},{type:'smrk',x:-10.5,z:8.5}])
  const {data,width}=map.image
  const at=(x,z,c)=>data[4*((z+width/2)*width+x+width/2)+c]
  assert.ok(at(10,8,2)>at(14,8,2)&&at(14,8,2)>0)
  assert.equal(at(20,8,2),0)
  assert.equal(at(-11,8,2),0)
  assert.ok(at(-37,-13,1)>100)
  for(const [x,z] of [[-37,-13],[0,25],[40,10]]){
    const height=16*(at(x,z,0)/255-.5)
    assert.ok(Math.abs(height-elevation(x+.5,z+.5))<.032)
  }
  map.dispose()
})

test('Oko přivyká pasece plynule, nezávisle na počtu snímků a ve fotorežimu zůstane expozice stejná',()=>{
  const wood=adaptExposure(null,0,25,0),meadow=adaptExposure(null,0,-8,0)
  assert.ok(wood>meadow)
  let a=wood,b=wood
  for(let i=0;i<30;i++)a=adaptExposure(a,0,-8,1/30)
  for(let i=0;i<60;i++)b=adaptExposure(b,0,-8,1/60)
  assert.ok(Math.abs(a-b)<1e-10&&a>meadow&&a<wood)
  assert.equal(adaptExposure(a,0,25,0),a)
  assert.ok(adaptExposure(a,0,25,.1)>a)
})

test('Slunce nemění směr při přechodu mezi chůzí a řezem',()=>{
  const sun=new DirectionalLight(),shadows=closeShadows(new Scene(),sun,{shadowMap:{}})
  for(const position of [{x:-39,z:-13},{x:41,z:10}]){
    shadows.on(position)
    assert.ok(sun.position.clone().sub(sun.target.position).normalize().distanceTo(direction)<1e-12)
    shadows.off()
    assert.ok(sun.position.equals(direction))
    assert.equal(sun.target.position.length(),0)
  }
  shadows.dispose()
})
