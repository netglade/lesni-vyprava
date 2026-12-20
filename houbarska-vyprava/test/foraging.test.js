import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {generate,start,distance,fitsHabitat,collectible} from '../dist/ecology.js'
import {readModels} from '../dist/details.js'
import {planForest} from '../dist/forest.js'
import {footprints} from '../dist/groundcover.js'
import {obstacles,walkPath} from '../dist/walk.js'

const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))

test('Větší mladé houby v uložené výpravě nepřesunou nálezy ani nezmění jejich krytí',()=>{
  const base=generate(4,9)
  const original=base.finds.map(({placementScale, ...f})=>({...f,scale:placementScale??f.scale}))
  const previous=planForest({...base,finds:original},models).world.finds
  const current=planForest(base,models).world.finds
  const positions=rows=>rows.map(f=>[f.index,f.x,f.z,f.difficulty])
  assert.deepEqual(positions(current),positions(previous))
  assert.ok(current.some(f=>f.condition==='young'&&f.scale>previous[f.index].scale))
})

function neighbours(finds,id){
  const rows=id?finds.filter(f=>f.id===id):finds
  return rows.filter(f=>rows.some(q=>q!==f&&distance(f,q)<1)).length/rows.length
}

test('První dvojice zůstává na místě, další nálezy mají různé rozestupy a tři stupně krytí',()=>{
  let chanterelles=0,boletes=0
  for(const [seed,month] of [[142,6],[1337,7],[37,8],[661,9],[8128,10],[529,11]]){
    const base=generate(seed,month)
    const {world,plan,layout}=planForest(base,models)
    const {finds}=world
    assert.deepEqual(finds.filter(f=>distance(f,start)<3),base.finds.slice(0,2))
    assert.equal(finds.length,base.finds.length)
    const groups=Object.groupBy(finds.slice(2),f=>f.difficulty)
    const quarter=Math.round((finds.length-2)/4)
    assert.equal(groups.easy.length,quarter)
    assert.equal(groups.medium.length,finds.length-2-2*quarter)
    assert.equal(groups.hard.length,quarter)

    const fronds=footprints(),fixed=footprints()
    for(const p of plan.ferns)fronds.add(p.x,p.z,.39*p.s)
    for(const p of plan.bilberries)fronds.add(p.x,p.z,.22*p.s)
    for(const p of world.trees)fixed.add(p.x,p.z,p.r+.52)
    for(const p of world.rocks)fixed.add(p.x,p.z,p.r+.24)
    for(const p of plan.conifers)fixed.add(p.x,p.z,.33*p.s+.20)
    for(const p of plan.saplings)fixed.add(p.x,p.z,.38*p.s+.14)
    for(const f of finds){
      const {x,z,difficulty,...identity}=f
      assert.deepEqual({...identity,x,z},{...base.finds[f.index],x,z})
      assert.ok(fitsHabitat(f,f.id,world.trees[f.tree]))
      assert.ok(!fixed.near(x,z,0)&&!layout.occupied.near(x,z,.32))
      assert.ok(!finds.some(q=>q!==f&&distance(f,q)<.36))
    }
    // Probe the actual rendered plant centres independently of the scoring code.
    const share=(rows,r)=>rows.filter(f=>fronds.near(f.x,f.z,r)).length/rows.length
    assert.ok(share(groups.easy,.3)<.05)
    assert.ok(share(groups.medium,.3)>.65&&share(groups.medium,.05)<.25)
    assert.ok(share(groups.hard,.05)>.8)
    assert.ok(neighbours(finds)<.48&&neighbours(finds)<neighbours(base.finds)-.24)
    if(month!==11){
      chanterelles+=neighbours(finds,'liska')
      boletes+=neighbours(finds,'smrk')
    }
    const barriers=[...obstacles(world),...layout.obstacles]
    for(const f of groups.hard.filter(collectible).filter((_,i)=>i%12===0)){
      assert.ok(walkPath(start,f,barriers))
    }
  }
  assert.ok(chanterelles>boletes*1.6)
})

test('Seříznuté třeně a ostatní nálezy zůstanou po obnovení na stejných místech',()=>{
  const base=generate(661,9),first=planForest(base,models).world
  const basket=first.finds.filter(collectible).filter((_,i)=>i%9===0)
  for(const f of basket)base.finds[f.index].taken=true
  const resumed=planForest(base,models).world
  for(const f of basket)first.finds[f.index].taken=true
  assert.deepEqual(resumed.finds,first.finds)
})
