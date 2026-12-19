import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {random} from '../dist/ecology.js'
import {scenes,nextScene,titleAsset} from '../dist/title-scenes.js'

test('Úvod vystřídá všechny čtyři pohledy a neopakuje záběr ani mezi sériemi',()=>{
  const ids=new Set(scenes.map(s=>s.id))
  assert.equal(ids.size,4)
  for(const rand of [random(5347),()=>0,()=>.99999]){
    let state=null
    for(let i=0;i<30;i++){
      const seen=new Set()
      for(let j=0;j<ids.size;j++){
        const next=nextScene(JSON.parse(JSON.stringify(state)),rand)
        assert.notEqual(next.last,state?.last)
        seen.add(next.last)
        assert.equal(next.remaining.length,ids.size-j-1)
        state=next
      }
      assert.deepEqual(seen,ids)
    }
  }
})

test('Neznámé nebo duplicitní záběry z úložiště se vynechají',()=>{
  const state={last:'pesina',remaining:['stary','pesina','hrib','hrib']}
  assert.deepEqual(nextScene(state),{last:'hrib',remaining:[]})
  assert.notEqual(nextScene({last:'pesina',remaining:42},()=>0).last,'pesina')
})

test('Každý pohled má vlastní snímky, hloubku a větve se správnou kamerou',()=>{
  const names=new Set()
  for(const {id,pose:[x,z,,yaw,pitch]} of scenes){
    function asset(part){
      const name=titleAsset(id,part)
      assert(!names.has(name),name)
      names.add(name)
      return new URL('../dist/art/'+name,import.meta.url)
    }
    for(const part of ['poster','pruchod.jpg','hloubka.webp'])assert(statSync(asset(part)).size>0)
    const data=readFileSync(asset('koruny.bin'))
    const n=data.readUInt32LE(0)
    const meta=JSON.parse(data.toString('utf8',4,4+n))
    assert.deepEqual([meta.eye[0],meta.eye[2],meta.yaw,meta.pitch],[x,z,yaw,pitch])
    assert(meta.layout.length>0)
    let size=(n+7)&~3
    for(const {vertices,indices} of meta.layout){
      assert(vertices>0&&indices>0&&indices%3===0)
      size+=vertices*32+indices*(vertices>65535?4:2)
    }
    assert.equal(data.length,size)
  }
})
