import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferGeometry,Float32BufferAttribute,Matrix4,Mesh,Scene,Uint8BufferAttribute,Vector3,Triangle} from '../dist/vendor/three.module.min.js'
import {readModels} from '../dist/details.js'
import {mossBeds} from '../dist/epiphytes.js'

const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
const library={models,maps:{sprigs:{},'sprigs-a':{}}}
const corner=new Vector3(44,1,-17),normal=new Vector3(.81,.15,-.56).normalize()
const player={x:44,z:-15,yaw:0}
function setup(seed){
  const scene=new Scene(),moss=mossBeds(scene,{},library,seed)
  const p=corner.clone(),n=normal.clone()
  for(let i=0;i<32;i++)moss.add(p,n,.03+.13*i/31,.64)
  moss.add(p,n,.12,0)
  p.set(0,0,0);n.set(0,1,0)
  moss.move(player)
  return {scene,moss}
}

test('Polštářky následují sklon kůry a lodyžky vyrůstají přímo z povrchu mechu',()=>{
  const {scene,moss}=setup(5462)
  assert.equal(scene.children.length,6)
  let count=0
  for(let i=0;i<6;i+=2){
    const base=scene.children[i],fine=scene.children[i+1],matrix=new Matrix4()
    count+=base.count
    assert.equal(base.count,fine.count)
    for(let j=0;j<base.count;j++){
      base.getMatrixAt(j,matrix)
      assert.ok(new Vector3().setFromMatrixPosition(matrix).distanceTo(corner)<1e-6)
      assert.ok(new Vector3().setFromMatrixColumn(matrix,1).normalize().distanceTo(normal)<1e-6)
    }
    const p=base.geometry.attributes.position,index=base.geometry.index
    base.geometry.computeBoundingBox()
    const {min,max}=base.geometry.boundingBox
    assert.ok(min.y<-.13&&max.y>.064&&max.y<.16)
    assert.ok(base.material.transparent&&!base.material.depthWrite)
    assert.ok(!fine.material.transparent&&fine.material.depthWrite)
    const triangles=[]
    for(let j=0;j<index.count;j+=3){
      const read=k=>new Vector3().fromBufferAttribute(p,index.getX(j+k))
      triangles.push(new Triangle(read(0),read(1),read(2)))
    }
    const {anchor,trait}=fine.geometry.attributes
    assert.ok(trait.array.includes(2))
    const seen=new Set(),point=new Vector3(),closest=new Vector3()
    for(let j=0;j<anchor.count;j++){
      point.fromBufferAttribute(anchor,j)
      const id=point.toArray().join(',')
      if(seen.has(id))continue
      seen.add(id)
      assert.ok(triangles.some(t=>t.closestPointToPoint(point,closest).distanceToSquared(point)<1e-12))
    }
    assert.ok(seen.size>300)
  }
  assert.equal(count,32)
  moss.dispose()
  assert.equal(scene.children.length,0)
})

test('Mech se za hranicí dohledu nevykresluje a po návratu má tytéž tvary a odstíny',()=>{
  const {scene,moss}=setup(12345)
  const snapshot=()=>scene.children.map(m=>[m.count,m.instanceMatrix.array.slice(),m.instanceColor.array.slice()])
  const initial=snapshot()
  moss.move({...player,z:corner.z+7})
  assert.equal(scene.children.filter(m=>m.visible).length,3)
  moss.move({...player,z:corner.z+15})
  assert.ok(scene.children.every(m=>!m.visible&&!m.count))
  moss.move(player)
  assert.deepEqual(snapshot(),initial)
  const n=new Vector3(0,1,0)
  for(let i=0;i<600;i++)moss.add(corner,n,.075,.7)
  moss.move(player)
  assert.equal(scene.children.length,6)
  for(const m of scene.children){
    assert.ok(m.count<=m.instanceMatrix.count)
    for(const a of Object.values(m.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
    assert.ok(m.geometry.index.array.every(k=>k<m.geometry.attributes.position.count))
  }
  moss.dispose()
})

test('Mech se prodlouží podél kořene a přes oba boky kopíruje sklon kůry',()=>{
  const scene=new Scene(),moss=mossBeds(scene,{},library,14657)
  const p=new Vector3(12.4,.136,-4.923),n=new Vector3(0,1,0)
  moss.add(p,n,.10,.9)
  const wood=new BufferGeometry()
  wood.setAttribute('position',new Float32BufferAttribute([
    p.x,p.y-.03,p.z-.055, p.x,p.y,p.z, p.x,p.y-.03,p.z+.055
  ],3))
  wood.setAttribute('barkInfo',new Uint8BufferAttribute([
    210,180,0,180, 236,185,0,200, 201,188,0,201
  ],4,true))
  scene.add(new Mesh(wood))
  moss.move({x:p.x,z:p.z+1,yaw:0})
  assert.equal(scene.children.length,3)
  for(const mesh of scene.children.slice(1)){
    const m=new Matrix4()
    mesh.getMatrixAt(0,m)
    const along=new Vector3().setFromMatrixColumn(m,0),across=new Vector3().setFromMatrixColumn(m,2)
    assert.ok(Math.abs(along.x)>.14&&Math.abs(along.z)<1e-5)
    assert.ok(Math.abs(across.z)<.13&&Math.abs(across.x)<1e-5)
    assert.ok(Math.abs(mesh.instanceColor.getY(0)-.03/.055)<.0001)
    assert.ok(new Vector3().setFromMatrixPosition(m).distanceTo(p)<1e-6)
  }
  moss.dispose()
  assert.equal(scene.children.length,1)
  wood.dispose()
})
