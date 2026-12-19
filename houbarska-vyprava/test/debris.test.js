import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from '../dist/vendor/three.module.min.js'
import {generate,pathDist,terrainSurface} from '../dist/ecology.js'
import {debris} from '../dist/debris.js'

const player={x:-14,z:-23}
function stand(type,seed=661){
  const trees=[]
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    trees.push({x:player.x+i*3.1,z:player.z+j*3.2,r:.3,h:16,type})
  }
  return {seed,trees,rocks:[{x:-14,z:-21.5,r:.2}],finds:[{x:-15,z:-24,scale:1}]}
}
function start(world,p=player){
  const scene=new Scene(),layer=debris(scene,world,{})
  layer.move(p)
  return {scene,layer}
}
function visible(scene){return scene.children.filter(m=>m.visible)}
function snapshot(scene){
  return visible(scene).map(({geometry:g})=>[g.attributes.position.array.slice(),g.attributes.tint.array.slice(),g.index.array.slice()])
}

// At either end of the woody core all ten samples of a ring coincide.
// Measure the actual horizontal length without any test-only metadata.
function cones(scene){
  const lengths=[]
  for(const m of visible(scene)){
    if(m.material.transparent)continue
    const a=m.geometry.attributes.position
    function tip(i){
      for(let j=1;j<10;j++){
        if(Math.abs(a.getX(i)-a.getX(i+j))>.000005||Math.abs(a.getZ(i)-a.getZ(i+j))>.000005)return false
      }
      return true
    }
    for(let i=0;i+109<a.count;i++){
      if(!tip(i)||!tip(i+100))continue
      lengths.push(Math.hypot(a.getX(i+100)-a.getX(i),a.getZ(i+100)-a.getZ(i)))
    }
  }
  return lengths
}

test('Rozměry šišek určuje skutečná koruna nad místem dopadu',()=>{
  for(const [type,lo,hi] of [['smrk',.09,.13],['borovice',.04,.06],['buk',0,0]]){
    const {scene,layer}=start(stand(type))
    const lengths=cones(scene)
    assert.ok(visible(scene).length>0)
    if(type==='buk')assert.equal(lengths.length,0)
    else{
      assert.ok(lengths.length>10)
      assert.ok(lengths.every(l=>l>lo-.00001&&l<hi+.00001))
      assert.ok(Math.max(...lengths)-Math.min(...lengths)>.65*(hi-lo))
    }
    layer.dispose()
  }
  const {scene,layer}=start({...stand('smrk'),trees:[]})
  assert.equal(scene.children.length,0)
  layer.dispose()
})

test('Šupiny, větve a jejich kontaktní stíny leží na terénu mimo překážky a pěšinu',()=>{
  const world=stand('smrk'),ground=terrainSurface()
  const {scene,layer}=start(world)
  const obstacles=[...world.trees,...world.rocks,{...world.finds[0],r:.28}]
  let solid=0,shadow=0,lifted=0
  for(const m of visible(scene)){
    const g=m.geometry,{position:p,tint}=g.attributes
    assert.equal(p.count,tint.count)
    assert.ok(tint.normalized)
    assert.ok(p.array.every(Number.isFinite))
    assert.ok(g.index.array.every(i=>i<p.count))
    assert.ok(m.material.transparent!==m.material.depthWrite)
    assert.ok(!m.material.vertexShader.includes('proposal'))
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),h=p.getY(i)-ground(x,z)
      for(const o of obstacles)assert.ok((o.x-x)**2+(o.z-z)**2>o.r**2)
      if(m.material.transparent){
        shadow++
        assert.ok(h>.0011&&h<.0013)
      }else{
        solid++
        if(h>.013)lifted++
        assert.ok(h>-.009&&h<.13)
        // The entire piece has gone below the soil before a tile can hide.
        assert.ok(h-.255*tint.getW(i)-.008<-.007)
      }
    }
  }
  assert.ok(solid>10000&&lifted>300&&shadow>1000)
  layer.dispose()

  const trail=start(generate(661,9),{x:0,z:25})
  let verge=Infinity
  for(const m of visible(trail.scene)){
    const p=m.geometry.attributes.position
    for(let i=0;i<p.count;i++)verge=Math.min(verge,pathDist(p.getX(i),p.getZ(i)))
  }
  assert.ok(verge>.67&&verge<1)
  trail.layer.dispose()
})

test('Vycházka, změna směru a sběr neovlivní rozmístění ani tvar opadu',()=>{
  const world=stand('borovice'),{scene,layer}=start(world)
  const first=snapshot(scene),initial=visible(scene)
  for(let i=0;i<20;i++)layer.move({...player,yaw:i*.63})
  assert.deepEqual(visible(scene),initial)
  const held=scene.children.slice()
  let released=0,materials=0
  for(const m of held)m.geometry.addEventListener('dispose',()=>released++)
  for(const m of new Set(held.map(m=>m.material)))m.addEventListener('dispose',()=>materials++)
  layer.move({x:36,z:21})
  assert.equal(released,held.length)
  assert.equal(scene.children.length,0)
  assert.equal(materials,0)
  world.finds[0].taken=true
  layer.move(player)
  assert.deepEqual(snapshot(scene),first)
  layer.dispose()
  assert.equal(scene.children.length,0)
  assert.equal(materials,2)
  const revisit=start(world)
  assert.deepEqual(snapshot(revisit.scene),first)
  revisit.layer.dispose()
})

test('Při chůzi zůstávají v paměti pouze místní buňky a dva společné materiály',()=>{
  const {scene,layer}=start(generate(661,9),{x:-22,z:20})
  const materials=new Set(scene.children.map(m=>m.material))
  for(let i=0;i<540;i++){
    const p={x:-22+i*.097,z:20+Math.sin(i*.022)*3}
    layer.move(p)
    assert.ok(scene.children.length<96)
    for(const m of scene.children){
      assert.ok(materials.has(m.material))
      const c=m.geometry.boundingSphere.center
      assert.ok(Math.hypot(c.x-p.x,c.z-p.z)<13)
      const eye=m.material.uniforms.debrisEye.value
      assert.ok(eye.x===p.x&&eye.y===p.z)
    }
  }
  layer.dispose()
  assert.equal(scene.children.length,0)
})
