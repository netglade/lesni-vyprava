import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,random,clearing,distance,pathDist,start,sign} from '../dist/ecology.js'
import {addTree} from '../dist/trees.js'

test('Obnova porostu zachová nálezy, hostitelské stromy a volné místo u cest',()=>{
  for(let month=6;month<=11;month++){
    const seed=month*19971
    const before=generate(seed,month,1),after=generate(seed,month,2)
    assert.deepEqual(after.finds,before.finds)
    assert.deepEqual(after.rocks,before.rocks)
    assert.equal(after.trees.length,before.trees.length)
    const hosts=new Set(after.finds.map(f=>f.tree))
    let moved=0
    for(const t of after.trees){
      const old=before.trees[t.index]
      assert.equal(old.growth,undefined)
      if(!distance(t,old)){
        assert.equal(t.type,old.type)
        assert.equal(t.r,old.r)
        continue
      }
      moved++
      assert.ok(t.index>=4&&!hosts.has(t.index))
      assert.ok(t.h<9.5&&clearing(t.x,t.z)>=8.7&&pathDist(t.x,t.z)>=1.9)
      assert.ok(distance(t,start)>=5&&distance(t,sign)>=2.6)
      assert.ok(after.trees.every(p=>p===t||distance(t,p)>=1.72))
      assert.ok(after.finds.every(p=>distance(t,p)>=1.17))
      assert.ok(after.rocks.every(p=>distance(t,p)>=p.r+.42))
    }
    assert.ok(moved>40)
  }
})

test('Řidší ostrůvky a skupiny mlází se střídají i mimo původní mlaziny',()=>{
  function patches({trees}){
    let sparse=0,dense=0
    for(let x=-32;x<=32;x+=2)for(let z=-32;z<=32;z+=2){
      if(x*x+z*z>29**2||clearing(x,z)<13||pathDist(x,z)<2)continue
      const group=trees.filter(t=>(t.x-x)**2+(t.z-z)**2<25)
      if(group.length<=1)sparse++
      if(group.length>=5&&group.filter(t=>t.h<9.5).length>=2)dense++
    }
    return {sparse,dense}
  }
  const old=patches(generate(661,9,1)),now=patches(generate(661,9))
  assert.ok(now.sparse>old.sparse&&now.dense>old.dense)
})

function model(t){
  const vertices=[],tips=[],wood={
    pos:[],quad(){},point(x,y,z,nx,ny,nz,u,v,tone){
      assert.ok(Number.isFinite(x+y+z+nx+ny+nz+u+v))
      this.pos.push(x,y,z)
      vertices.push({x,y,z,cut:tone[0]>4})
    }
  }
  const crown={spray(slot,p){tips.push(p)},add(kind,p){tips.push(p)}}
  const rings=addTree(t,wood,crown,crown,random(661^Math.imul(t.index+1,74287)),.33,{shadow(){}})
  return {rings,tips,vertices}
}

test('Břízy se k volnému prostoru stáčejí mírně a až nad úrovní očí',()=>{
  const birches=generate(661,9).trees.filter(t=>t.type==='briza'&&t.growth.lean)
  assert.ok(birches.length>0)
  for(const t of birches.slice(0,8)){
    const trunk=edge=>model({...t,growth:{...t.growth,edge}}).rings
    const shaded=trunk(0),open=trunk(1)
    for(let i=0;i<open.length;i++){
      if(open[i].every(p=>p.y<=t.y+1.6))assert.deepEqual(open[i],shaded[i])
    }
    const tip=open.at(-1)
    const x=tip.reduce((sum,p)=>sum+p.x,0)/tip.length
    const z=tip.reduce((sum,p)=>sum+p.z,0)/tip.length
    assert.ok(distance({x,z},t)<t.h*Math.tan(8.5*Math.PI/180))
    assert.ok(distance(tip[0],shaded.at(-1)[0])>.03*t.h)
  }
})

test('Dvoják sdílí patu kmene a zlomený smrk má uzavřený lom bez špičky',()=>{
  const {trees}=generate(661,9)
  const twin=trees.find(t=>t.growth.fork)
  const single=model({...twin,growth:{...twin.growth,fork:false}})
  const pair=model(twin)
  assert.deepEqual(pair.rings[0],single.rings[0])
  assert.ok(pair.tips.length>single.tips.length)
  const spruce=trees.find(t=>t.growth.broken)
  const {rings,tips,vertices}=model(spruce)
  const rim=rings.at(-1),cut=vertices.filter(v=>v.cut&&v.y>spruce.y+spruce.h-.5)
  assert.equal(cut.length,rim.length+2)
  for(const [i,p] of rim.entries())assert.deepEqual([cut[i].x,cut[i].y,cut[i].z],p.toArray())
  assert.ok(tips.every(p=>p.y<spruce.y+spruce.h))
})
