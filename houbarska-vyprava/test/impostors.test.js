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
  assert.equal(rig.draws,2)
  rig.eye.position.z=-22
  assert.equal(rig.step().length,0)
  rig.eye.position.z=31
  assert.equal(rig.step().length,0)
  assert.equal(rig.draws,2)
  rig.cache.dispose()
  assert.equal(rig.disposed,1)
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
