import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Mesh,PlaneGeometry,PerspectiveCamera,Scene,Vector3} from '../dist/vendor/three.module.min.js'
import {standImpostors} from '../dist/impostors.js'

function setup(count=1){
  const scene=new Scene(),eye=new PerspectiveCamera(67,2,.028,96)
  const groups=new Map(),targets=new Set()
  let draws=0,disposed=0,active=null,last
  const renderer={
    getRenderTarget:()=>active,
    setRenderTarget(t){active=t},
    render(source,camera){
      draws++
      assert.ok(active.depthTexture)
      if(!targets.has(active)){
        targets.add(active)
        active.addEventListener('dispose',()=>disposed++)
      }
      last={source,camera}
    }
  }
  for(let i=0;i<count;i++){
    const parts=[0,1].map(j=>{
      const mesh=new Mesh(new PlaneGeometry())
      mesh.geometry.boundingBox=new Box3(new Vector3(-9,j*8,-62),new Vector3(8,j*8+9,-50))
      scene.add(mesh)
      return mesh
    })
    groups.set(i,parts)
  }
  const cache=standImpostors(renderer,scene,groups)
  function step(walking=true,intersectsBox=()=>true){
    cache.select(eye,{intersectsBox},walking)
    cache.capture(eye)
    assert.equal(active,null)
    return scene.children.filter(m=>m.visible&&m.material.uniforms?.distanceToPlane)
  }
  return {eye,step,cache,groups,targets,renderer,get last(){return last},get draws(){return draws},get disposed(){return disposed}}
}

test('Celý porost sdílí jeden pohled a hloubku, samotné otočení jej neobnoví',()=>{
  const rig=setup()
  const [card]=rig.step()
  const {source,camera}=rig.last
  assert.ok(card)
  assert.equal(source.children.length,2)
  card.updateMatrixWorld()
  for(const [i,m] of rig.groups.get(0).entries()){
    assert.equal(source.children[i].geometry,m.geometry)
    assert.equal(m.visible,false)
    const {min,max}=m.geometry.boundingBox
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
      const corner=new Vector3(x,y,z),p=corner.clone().project(camera)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1.00001)
      const ray=card.localToWorld(new Vector3(p.x/2,p.y/2,0)).normalize()
      assert.ok(ray.distanceTo(corner.normalize())<1e-6)
    }
  }
  rig.eye.rotation.y+=.51
  assert.equal(rig.step()[0],card)
  assert.equal(rig.draws,1)
  assert.equal(rig.step(false).length,0)
  assert.equal(rig.step(true,()=>false).length,0)
  assert.equal(rig.step()[0],card)
  rig.eye.position.x=4
  assert.equal(rig.step()[0],card)
  assert.ok(rig.groups.get(0)[0].userData.standView.active)
  assert.equal(rig.draws,2)
  rig.eye.position.z=-22
  assert.equal(rig.step().length,0)
  rig.eye.position.z=31
  assert.equal(rig.step().length,0)
  assert.equal(rig.draws,2)
  rig.cache.dispose()
  assert.equal(rig.disposed,rig.targets.size)
})

test('Obnova vzdáleného porostu rozdělí pixely mezi dva pohledy bez děr a vrátí starý cíl',()=>{
  const rig=setup()
  const [first]=rig.step()
  const band=m=>m.material.uniforms.band.value
  for(let n=1;n<=4;n++){
    rig.eye.position.x=2*n
    let previous=0
    for(let i=1;i<=6;i++){
      const cards=rig.step().sort((a,b)=>band(a).x-band(b).x)
      assert.equal(cards.length,i===6?1:2)
      assert.equal(band(cards[0]).x,0)
      assert.equal(band(cards.at(-1)).y,1)
      if(i<6)assert.equal(band(cards[0]).y,band(cards[1]).x)
      assert.ok(band(cards[0]).y>previous)
      previous=band(cards[0]).y
      assert.ok(rig.groups.get(0)[0].userData.standView.active)
    }
    if(n===1)assert.equal(first.visible,false)
  }
  assert.equal(rig.targets.size,2)
  assert.equal(rig.draws,5)
  rig.cache.dispose()
  assert.equal(rig.disposed,2)
})

test('Přechod mezi pohledem a modely má společnou masku a při focení se ihned zruší',()=>{
  const rig=setup(),parts=rig.groups.get(0),view=parts[0].userData.standView
  rig.eye.position.z=-17
  assert.equal(rig.step().length,0)
  rig.eye.position.z=-16
  for(let i=1;i<=6;i++){
    const [card]=rig.step()
    assert.equal(view.fade,i/6)
    assert.equal(card.material.uniforms.band.value.y,view.fade)
    assert.equal(view.active,i===6)
    assert.equal(parts[1].userData.standView,view)
  }
  rig.eye.position.z=-17.9
  rig.step()
  rig.eye.position.z=-18.1
  for(let i=5;i>0;i--){
    const cards=rig.step()
    assert.equal(view.fade,i/6)
    assert.equal(view.active,false)
    assert.equal(Math.max(...cards.map(m=>m.material.uniforms.band.value.y)),view.fade)
  }
  assert.equal(rig.step(false).length,0)
  assert.equal(view.fade,0)
  assert.equal(view.active,false)
  rig.cache.dispose()
})

test('Za snímek přibude nejvýše jeden pohled, zaplněná paměť zachová viditelné porosty',()=>{
  const rig=setup(64)
  for(let i=0;i<64;i++){
    assert.equal(rig.step().length,Math.min(i+1,56))
    assert.equal(rig.draws,Math.min(i+1,56))
  }
  assert.equal(rig.targets.size,56)
  let n=0
  assert.equal(rig.step(true,()=>++n>56).length,1)
  assert.equal(rig.targets.size,56)
  assert.equal(rig.draws,57)
  rig.cache.dispose()
  assert.equal(rig.disposed,56)
})

test('Po chybě předrenderování se obnoví původní cíl vykreslování',()=>{
  const rig=setup()
  const previous={}
  rig.renderer.setRenderTarget(previous)
  rig.renderer.render=()=>{throw Error('capture')}
  assert.throws(()=>rig.step(),/capture/)
  assert.equal(rig.renderer.getRenderTarget(),previous)
  rig.cache.dispose()
})
