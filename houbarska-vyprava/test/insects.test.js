import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {area,clearing,distance,generate,glen,moisture,pathDist,radius,start,terrainSurface} from '../dist/ecology.js'
import {antPath,insectCover,insectHabitats} from '../dist/insect-habitats.js'
import {insects} from '../dist/insects.js'
import {workerPosition} from '../dist/anthill.js'
import {clearLine,obstacles} from '../dist/walk.js'
import {landscape,readModels} from '../dist/details.js'
import {Scene,Texture,Vector3} from '../dist/vendor/three.module.min.js'

test('Hmyz má stálá řídká stanoviště podle prostředí a sezóny, nezávislá na sběru',()=>{
  const keys=new Set()
  for(const seed of [0,42,529,5347,71,8836]){
    const world=generate(seed,9),{sites}=insectHabitats(world)
    world.finds[0].taken=true
    assert.deepEqual(insectHabitats(world).sites,sites)
    assert.deepEqual(new Set(sites.map(s=>s.kind)),new Set(['butterfly','bee','beetle','nest','midges']))
    assert.ok(sites.length<=16)
    keys.add(sites.find(s=>s.kind==='nest').x)
    for(const s of sites){
      assert.ok(Math.hypot(s.x,s.z)<radius-2&&distance(s,start)>3.8)
      for(const q of sites)if(s!==q)assert.ok(distance(s,q)>(s.kind===q.kind?2*s.range:5))
      if(s.kind==='bee')assert.ok(clearing(s.x,s.z)<7.9&&pathDist(s.x,s.z)>.65)
      if(s.kind==='butterfly')assert.ok(pathDist(s.x,s.z)<.01)
      if(s.kind==='beetle')assert.ok(pathDist(s.x,s.z)<.28&&area(s.x,s.z)!=='okraj')
      if(s.kind==='midges')assert.ok(glen(s.x,s.z)>.35||moisture(s.x,s.z)>.61)
    }
  }
  assert.equal(keys.size,6)
  const late=insectHabitats(generate(5347,11)).sites
  assert.ok(late.length<=6&&!late.some(p=>['bee','butterfly'].includes(p.kind)))
})

test('Proud mravenců vede souvisle z pěšiny k jehličnanu a projde jím hráč i mezi kládami',()=>{
  const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
  const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  for(const seed of [529,624,181]){
    const world=generate(seed,9),growth=insectCover()
    const detail=landscape(new Scene(),world,{shadow(){}},{},{models,maps:{}},growth)
    const {sites}=insectHabitats(world,detail.occupied,growth),barriers=[...obstacles(world),...detail.obstacles]
    const colonies=sites.filter(s=>s.kind==='nest')
    assert.ok(colonies.length>=1&&colonies.length<=2)
    for(const s of colonies){
      assert.ok(world.trees.some(t=>['borovice','smrk'].includes(t.type)&&distance(s,t)<2.1))
      assert.ok(moisture(s.x,s.z)<=.62&&pathDist(s.x,s.z)>2)
      let p=antPath(s,1)
      assert.ok(pathDist(p.x,p.z)<.001)
      assert.ok(distance(p,s)>3&&distance(p,s)<5.3)
      for(let j=99;j>=0;j--){
        const q=antPath(s,j/100)
        assert.ok(clearLine(p,q,barriers,.26))
        assert.ok(world.finds.every(f=>distance(f,q)>.32))
        p=q
      }
      assert.equal(distance(p,s),0)
    }
    detail.dispose()
  }
})

test('Vzlet při přiblížení, pohyb dělnic po stezce, fotorežim a omezení vzdálených modelů',()=>{
  const world=generate(5347,9),{sites}=insectHabitats(world)
  const scene=new Scene(),ground=terrainSurface()
  const maps={babocka:new Texture(),needles:new Texture(),'needles-n':new Texture()}
  const bugs=insects(scene,world,{},maps,sites)
  const get=kind=>scene.getObjectByName(kind)
  let t=0
  function move(p){
    bugs.move(p,t+=.05)
    scene.updateMatrixWorld()
  }
  const butterfly=sites.find(p=>p.kind==='butterfly')
  move({...butterfly,z:butterfly.z+4})
  const body=get('butterfly').children[0].children[0],position=new Vector3()
  const y=body.getWorldPosition(position).y
  const p={...butterfly,z:butterfly.z+2.25}
  for(let i=0;i<42;i++)move(p)
  assert.ok(body.getWorldPosition(position).y>y+.7)
  const fixed=position.clone()
  for(let i=0;i<8;i++)move({...p,photo:true})
  assert.ok(body.getWorldPosition(position).equals(fixed))
  for(let i=0;i<130;i++)move(p)
  assert.ok(Math.abs(body.getWorldPosition(position).y-y)<.002)
  for(const site of sites){
    move(site)
    scene.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
    if(site.kind!=='nest')continue
    // Only the mound has a ground surface. The route is just moving workers.
    const nest=get('insects').children.find(n=>n.name==='nest'&&n.visible)
    const surfaces=[]
    nest.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh)surfaces.push(o.name)})
    assert.deepEqual(surfaces,['anthill'])
    const outgoing=workerPosition(site,.99,.009,1),turn=workerPosition(site,1,.009,1)
    const returning=workerPosition(site,1.01,.009,1)
    assert.ok(distance(outgoing,site)<distance(turn,site)&&distance(returning,site)<distance(turn,site))
    assert.ok(distance(outgoing,returning)<.025)
    assert.ok(distance(workerPosition(site,0,.009,1),workerPosition(site,2,.009,1))<.021)
    for(const u of [.92,.57,.25]){
      const player=antPath(site,u)
      move(player)
      const ants=nest.getObjectByName('ants')
      const a=ants.instanceMatrix.array
      assert.ok(ants.count>0)
      let seen=false
      for(let j=0;j<ants.count;j+=3){
        position.fromArray(a,j*16+12).applyMatrix4(ants.matrixWorld)
        if(distance(player,position)<.21){
          seen=true
          const height=position.y-ground(position.x,position.z)
          assert.ok(height>0&&height<.02)
        }
      }
      assert.ok(seen)
      const before=a.slice()
      for(let i=0;i<5;i++)move(player)
      assert.ok(before.some((v,i)=>v!==a[i]))
    }
  }
  move({x:100,z:100})
  assert.ok(get('insects').children.every(m=>!m.visible))
  bugs.dispose()
})
