import {footRadius} from '../dist/mushrooms.js'
import {readFileSync} from 'node:fs'
import {readModels,landscape} from '../dist/details.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from '../dist/vendor/three.module.min.js'
import {generate,terrainSurface} from '../dist/ecology.js'
import {localCover} from '../dist/groundcover.js'

test('Jemný mech roste i mezi nálezy a po návratu kopíruje stejný svah',()=>{
  const world=generate(661,9),f=world.finds[0],ground=terrainSurface()
  function layer(finds){
    const scene=new Scene(),cover=localCover(scene,{...world,finds},{})
    function sample(p){
      cover.move(p)
      const points=[]
      for(const m of scene.children){
        const {position:a}=m.geometry.attributes
        assert.ok(m.geometry.index.array.every(i=>i<a.count))
        for(let i=0;i<a.count;i++){
          const x=m.position.x+a.getX(i),z=m.position.z+a.getZ(i),y=m.position.y+a.getY(i)
          const d=Math.hypot(x-f.x,z-f.z)
          if(d>.22&&d<1.6){
            assert.ok(Math.abs(y-ground(x,z))<.17)
            points.push(x,y,z)
          }
        }
      }
      return points
    }
    const before=sample(f)
    assert.ok(before.length>5000)
    assert.deepEqual(sample({x:-10,z:-21}),[])
    assert.deepEqual(sample(f),before)
    return before
  }
  const empty=layer([])
  assert.deepEqual(layer([f]),empty)
  assert.deepEqual(layer([{...f,taken:true}]),empty)
})

test('Skenované výhonky nevytvoří kolem houby mezikruží ani další vrstvu',()=>{
  const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
  const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  const world=generate(661,9),f=world.finds[0],ground=terrainSurface()
  function shoots(finds){
    const scene=new Scene()
    const detail=landscape(scene,{...world,finds},{shadow(){}},{},{models,maps:{}})
    detail.closeTo(f)
    const points=[]
    for(const m of scene.children.filter(o=>o.material.defines.MOSS)){
      const a=m.instanceMatrix.array
      for(let j=0;j<m.count;j++){
        const k=j*16,x=a[k+12],y=a[k+13],z=a[k+14]
        assert.ok(Math.abs(y+.002-ground(x,z))<.00001)
        const d=Math.hypot(x-f.x,z-f.z)
        if(finds.length)assert.ok(d>footRadius(f)-.00001)
        if(d>footRadius(f)+.001)points.push(x,y,z)
      }
    }
    detail.dispose()
    assert.ok(points.length>3000&&points.length<60000)
    return points
  }
  assert.deepEqual(shoots([]),shoots([f]))
})

test('Otočení na místě vrátí výhonky do záběru a při sběru se zobrazí celé okolí',()=>{
  const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
  const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  const world=generate(661,9),scene=new Scene(),f=world.finds[0]
  const detail=landscape(scene,world,{shadow(){}},{},{models,maps:{}})
  const shoots=()=>scene.children.filter(m=>m.material.defines.MOSS)
    .map(m=>m.instanceMatrix.array.slice(0,16*m.count))
  detail.move(f)
  const all=shoots()
  assert.ok(all.length>0)
  detail.move(f,false,()=>false)
  assert.deepEqual(shoots(),[])
  detail.move(f,false,()=>true)
  assert.deepEqual(shoots(),all)
  detail.move(f,false,()=>false)
  detail.closeTo(f,f)
  assert.deepEqual(shoots(),all)
  detail.dispose()
})
