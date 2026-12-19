import test from 'node:test'
import assert from 'node:assert/strict'
import {weaveBasket,arrangeFinds} from '../dist/basket.js'
import {generate,collectible} from '../dist/ecology.js'
import {mushroom} from '../dist/mushrooms.js'
import {Box3,Vector3} from '../dist/vendor/three.module.min.js'

test('Proutěný koš má uzavřený obvod, zvýšený lem a prostor pro houby',()=>{
  const geometry=weaveBasket()
  for(const attr of Object.values(geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
  const {min,max}=geometry.boundingBox
  assert.ok(min.y>0&&min.y<.012&&max.y>.23)
  assert.ok(min.x<-.24&&max.x>.24&&min.z<-.16&&max.z>.16)
  assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))
  const points=geometry.attributes.position
  const sides=new Set()
  for(let i=0;i<points.count;i++){
    if(points.getY(i)<.13||points.getY(i)>.15)continue
    const a=Math.atan2(points.getZ(i),points.getX(i))
    sides.add(Math.floor((a+Math.PI)*96/(2*Math.PI))%96)
  }
  assert.equal(sides.size,96)
  geometry.dispose()
})

test('Pohled do košíku zachová konkrétní plodnice, jejich poměr velikostí a pořadí sběru',()=>{
  assert.equal(arrangeFinds([]).children.length,0)
  const harvest=generate(173,9).finds.filter(collectible)
  const mixed=[...new Map(harvest.map(f=>[f.id,f])).values()]
  const list=[...harvest.slice(0,8),...mixed]
  const before=structuredClone(list)
  const pile=arrangeFinds(list)
  assert.deepEqual(list,before)
  const displayed=list.slice(-12)
  assert.deepEqual(pile.children.map(o=>o.userData.find),displayed.map(f=>f.index))
  const ratio=pile.children[0].scale.x/displayed[0].scale
  for(const [i,model] of pile.children.entries()){
    const f=displayed[i]
    assert.equal(model.name,f.id)
    const axis=new Vector3(0,1,0).applyQuaternion(model.quaternion)
    assert.ok(axis.y>0&&axis.y<.74,`${f.id} má ležet na boku`)
    assert.ok(Math.abs(model.scale.y/f.scale-ratio)<1e-6)
    const actual=model.children[0].geometry
    const reference=mushroom(f.id,f.variant,f.condition).children[0].geometry
    for(const attr of ['position','color','uv'])assert.deepEqual(actual.attributes[attr].array,reference.attributes[attr].array)
    const {min,max}=new Box3().setFromObject(model,true)
    assert.ok(min.y>=.018&&max.y<.39)
    assert.ok(min.x>-.248&&max.x<.248&&min.z>-.17&&max.z<.17)
    actual.dispose()
  }
})

test('Samostatná houba se opírá o dno kloboukem i koncem třeně',()=>{
  const harvest=generate(173,9).finds.filter(collectible)
  const samples=new Map(harvest.map(f=>[f.id,f]))
  const point=new Vector3()
  for(const f of samples.values()){
    const [model]=arrangeFinds([{...f,taken:true}]).children
    model.updateMatrix()
    const g=model.children[0].geometry,pos=g.attributes.position
    const height=i=>point.fromBufferAttribute(pos,i).applyMatrix4(model.matrix).y
    let cap=Infinity,foot=Infinity
    const {start,count}=g.groups[0]
    for(let i=start;i<start+count;i++)cap=Math.min(cap,height(g.index.getX(i)))
    for(let i=0;i<pos.count;i++){
      if(pos.getY(i)<=g.userData.cut.height+.0001)foot=Math.min(foot,height(i))
    }
    // Both ends should reach the weave within one 5 mm placement cell.
    assert.ok(Math.min(cap,foot)>=.018&&Math.max(cap,foot)<.023,`${f.id}: ${cap}, ${foot}`)
    g.dispose()
  }
})

test('Do košíku přijde plodnice zakončená plochou řezu, v atlasu zůstává celá',()=>{
  const f={...generate(661,9).finds[0],taken:true}
  const picked=arrangeFinds([f]).children[0].children[0].geometry
  const whole=mushroom(f.id,f.variant,f.condition).children[0].geometry
  const h=whole.userData.cut.height
  assert.ok(Math.abs(picked.boundingBox.min.y-h)<1e-7)
  assert.ok(whole.boundingBox.min.y<h-.01)
  assert.equal(picked.boundingBox.max.y,whole.boundingBox.max.y)
  picked.dispose()
})
