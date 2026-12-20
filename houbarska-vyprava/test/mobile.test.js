import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mobile,mobileWidths,texturePath} from '../dist/mobile.js'
import {Batch} from '../dist/forest.js'
import {orchard} from '../dist/fruit.js'
import {generate} from '../dist/ecology.js'
import {Scene,Vector3} from '../dist/vendor/three.module.min.js'

test('Touch-only devices use compact assets while hybrid desktops keep full detail',async t=>{
  const previous=globalThis.matchMedia
  t.after(()=>{
    if(previous)globalThis.matchMedia=previous
    else delete globalThis.matchMedia
  })
  for(const fine of [true,false]){
    globalThis.matchMedia=query=>({matches:query.includes('fine')?fine:true})
    const profile=await import('../dist/mobile.js?fine='+fine)
    assert.equal(profile.mobile,!fine)
    assert.equal(profile.texturePath('ground.jpg'),fine?'./art/ground.jpg':'./art/mobile-ground.webp')
  }
})

test('Desktop uses original textures and every mobile replacement is packaged',()=>{
  assert.equal(mobile,false)
  for(const [name,width] of mobileWidths){
    assert.equal(texturePath(name),'./art/'+name)
    const url=new URL('../dist/'+texturePath(name,true),import.meta.url)
    const data=readFileSync(url)
    assert.equal(data.toString('ascii',8,12),'WEBP')
    const format=data.toString('ascii',12,16)
    const actual=format==='VP8X'?data.readUIntLE(24,3)+1:
      format==='VP8L'?(data.readUInt16LE(21)&16383)+1:data.readUInt16LE(26)&16383
    assert.equal(actual,width,name)
  }
  assert.equal(texturePath('gloves.jpg',true),'./art/gloves.jpg')
})

test('Mobile defers distant specimens but keeps the full tap range at original scale',()=>{
  const f=generate(661,9).finds[0]
  const make=compact=>orchard(new Scene(),{finds:[f]},()=>.11,null,compact)
  const phone=make(true),desktop=make(false)
  const eye=d=>({x:f.x,z:f.z+d})
  try{
    for(const stand of [phone,desktop])stand.move(eye(14))
    const item=phone.items[0]
    assert.equal(item.model,null)
    assert.ok(desktop.items[0].model)
    phone.move(eye(12))
    const model=item.model
    assert.ok(model&&!item.root.visible)
    for(const d of [8,3,1]){
      phone.move(eye(d))
      assert.equal(item.model,model)
      assert.ok(item.root.visible)
      assert.equal(item.root.scale.x,desktop.items[0].root.scale.x)
    }
    phone.move(eye(16))
    assert.equal(item.model,null)
  }finally{
    phone.dispose()
    desktop.dispose()
  }
})

test('Mobile wood keeps full precision joins, repeating UVs and bright birch bark',()=>{
  function wood(compact){
    const batch=new Batch(true,false,compact)
    batch.point(51.12345,.3456,-32.6543,-.6,.8,0,-.875,3.375,[2.94,.97,.94])
    return batch.mesh(null,new Scene()).geometry.attributes
  }
  const full=wood(false),small=wood(true)
  const bytes=attrs=>Object.values(attrs).reduce((n,a)=>n+a.array.byteLength,0)
  assert.equal(bytes(full),48)
  assert.ok(bytes(small)<bytes(full)*.65)
  assert.deepEqual(small.position.array,full.position.array)
  assert.ok(Math.abs(small.normal.getX(0)+.6)<.005)
  assert.equal(small.uv.getX(0),-.875)
  assert.equal(small.uv.getY(0),3.375)
  assert.ok(Math.abs(small.tone.getX(0)-2.94)<.003)
})

test('Compact birch sprays keep the same stem while reducing leaf geometry',()=>{
  function shoot(compact){
    const b=new Batch(false,true,compact)
    b.baseY=0
    b.spray(3,new Vector3(3,2,-1),.7,.45,-.2,.16,.03,.35,[1,1,1],.41)
    return b
  }
  const full=shoot(false),small=shoot(true)
  assert.ok(full.pos.length>small.pos.length*4)
  assert.equal(small.pos.length,6*3)
  assert.equal(small.faces.length,12)
  assert.ok(small.pos.every(Number.isFinite))
  assert.equal(small.flex[0],0)
  assert.equal(small.flex[1],0)
})
