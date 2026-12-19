import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene} from '../dist/vendor/three.module.min.js'
import {landscape,readModels} from '../dist/details.js'
import {generate,start} from '../dist/ecology.js'

test('Přechod detailu drží oba modely v dosahu a sleduje i malé kroky a fotorežim',()=>{
  const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
  const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  const scene=new Scene(),world=generate(5347,9)
  const detail=landscape(scene,world,{shadow(){}},{},{models,maps:{}})
  const levels=scene.children.filter(m=>m.material.defines.DETAIL_LOD)
  assert.ok(levels.length>0)
  const rock=world.rocks[0]
  function visible(){
    const ranges=[]
    for(const mesh of levels){
      const array=mesh.instanceMatrix.array
      for(let i=0;i<mesh.count;i++){
        if(Math.abs(array[i*16+12]-rock.x)<.001&&Math.abs(array[i*16+14]-rock.z)<.001)
          ranges.push(mesh.material.uniforms.limits.value.x)
      }
    }
    return ranges.sort((a,b)=>a-b)
  }
  detail.move(start,true)
  assert.deepEqual(visible(),[-13])
  function move(d,photo=false){
    detail.move({x:rock.x,z:rock.z+d,yaw:0,photo})
    return visible()
  }
  assert.deepEqual(move(10),[13])
  assert.deepEqual(move(11.8),[-13,13])
  assert.deepEqual(move(12.12),[-13,13])
  assert.deepEqual(move(13.9),[-13,13])
  const eye=levels[0].material.uniforms.lodEye.value
  assert.deepEqual(eye.toArray(),[rock.x,rock.z+13.9,0])
  move(13.98,true)
  assert.deepEqual(eye.toArray(),[rock.x,rock.z+13.98,1])
  assert.deepEqual(move(16),[-13])
  assert.deepEqual(move(32),[])
  detail.dispose()
})
