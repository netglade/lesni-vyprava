import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {area,clearing,distance,generate,glen,moisture,pathDist,radius,start,terrainSurface} from '../dist/ecology.js'
import {antPath,insectCover,insectHabitats} from '../dist/insect-habitats.js'
import {insects} from '../dist/insects.js'
import {beeDuration,insectModels} from '../dist/insect-models.js'
import {colonyWorkers} from '../dist/ant-workers.js'
import {clearLine,obstacles} from '../dist/walk.js'
import {landscape,readModels} from '../dist/details.js'
import {Scene,Texture,Vector3} from '../dist/vendor/three.module.min.js'

function checkPopulation(sites,month){
  const count=kind=>sites.filter(s=>s.kind===kind).length
  const expected=month<=9?[8,4,10,3]:month===10?[2,2,6,2]:[0,0,6,1]
  assert.deepEqual(['butterfly','bee','beetle','midges'].map(count),expected)
  assert.ok(count('nest')>=1&&count('nest')<=2)
}

test('Počty motýlů, čmeláků a chrobáků se mění s měsícem, sběr stanoviště neposouvá',()=>{
  const keys=new Set()
  for(const seed of [0,42,529,5347,71,8836]){
    const world=generate(seed,9),{sites}=insectHabitats(world)
    world.finds[0].taken=true
    assert.deepEqual(insectHabitats(world).sites,sites)
    checkPopulation(sites,9)
    keys.add(sites.find(s=>s.kind==='nest').x)
    for(const s of sites){
      assert.ok(Math.hypot(s.x,s.z)<radius-2&&distance(s,start)>3.8)
      for(const q of sites)if(s!==q){
        if(s.kind===q.kind)assert.ok(distance(s,q)>s.range+q.range)
        if(s.kind!==q.kind||s.kind==='bee')assert.ok(distance(s,q)>5)
      }
      if(s.kind==='bee')assert.ok(s.range>2.4&&clearing(s.x,s.z)<7.9&&pathDist(s.x,s.z)>.65)
      if(s.kind==='butterfly')assert.ok(pathDist(s.x,s.z)<.01)
      if(s.kind==='beetle')assert.ok(pathDist(s.x,s.z)<.28&&area(s.x,s.z)!=='okraj')
      if(s.kind==='midges')assert.ok(glen(s.x,s.z)>.35||moisture(s.x,s.z)>.61)
    }
  }
  assert.equal(keys.size,6)
  for(const month of [6,7,8,10,11])checkPopulation(insectHabitats(generate(5347,month)).sites,month)
})

test('Nová stanoviště zachovávají polohu původního mraveniště i všech rojů',()=>{
  const {sites}=insectHabitats(generate(529,9))
  const fixed=sites.filter(s=>s.kind==='nest'||s.kind==='midges')
  // Reference positions from v1.0.53, before the second placement pass.
  assert.deepEqual(fixed.map(s=>[s.kind,+s.x.toFixed(5),+s.z.toFixed(5)]),[
    ['nest',9.92260,6.66144],
    ['midges',-36.02301,-4.52082],
    ['midges',-25.19772,1.63813],
    ['midges',-8.83242,5.47883]
  ])
})

test('Proud mravenců vede souvisle z pěšiny k jehličnanu a projde jím hráč i mezi kládami',()=>{
  const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
  const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  for(const seed of [529,624,181]){
    const world=generate(seed,9),growth=insectCover()
    const detail=landscape(new Scene(),world,{shadow(){}},{},{models,maps:{}},growth)
    const {sites}=insectHabitats(world,detail.occupied,growth),barriers=[...obstacles(world),...detail.obstacles]
    checkPopulation(sites,9)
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

test('Mravenci se rozcházejí do stran, zastavují a vracejí se k hnízdu různými oblouky',()=>{
  const site={length:3.85,phase:2.4}
  const {workers,advance}=colonyWorkers(site)
  const trail=workers.filter(a=>a.onTrail)
  const turns=[],stopped=new Set(),crossed=new Set(),explored=new Set()
  let home=0
  for(let i=0;i<200;i++){
    const before=trail.map(a=>[a.dir,a.side,a.along,a.stride])
    advance(.1)
    for(const [j,a] of trail.entries()){
      const [dir,side,along,stride]=before[j]
      assert.ok(a.along>=0&&a.along<site.length+.045&&Math.abs(a.side)<.07)
      assert.ok(!a.carry||a.dir<0)
      if(a.dir!==dir){
        if(a.dir<0)turns.push(a.along)
        else home++
      }else{
        if(side*a.side<0)crossed.add(j)
        if(a.along===along&&a.stride===stride)stopped.add(j)
        if(a.probe&&(a.along-along)*dir<-.001)explored.add(j)
      }
    }
    const positions=trail.map(a=>a.along).sort((a,b)=>a-b)
    assert.ok(positions.every((p,j)=>!j||p-positions[j-1]<.37))
  }
  assert.ok(crossed.size>trail.length*.7&&stopped.size>trail.length*.7)
  assert.ok(explored.size>10&&home>5&&turns.length>5)
  assert.ok(Math.max(...turns)-Math.min(...turns)>.025)
})

test('Pohyb dělnic nezávisí na snímkové frekvenci a při pauze se zastaví',()=>{
  const site={length:4.7,phase:1.75}
  const slow=colonyWorkers(site),fast=colonyWorkers(site)
  for(let j=0;j<90;j++){
    slow.advance(1/30)
    fast.advance(1/60);fast.advance(1/60)
  }
  slow.advance(0)
  assert.deepEqual(slow.workers,fast.workers)
})

test('Čmelák letí hlavou napřed, přibrzdí ve vzduchu a dosedne na stejný květ',()=>{
  const flower=new Scene()
  const fly=insectModels({babocka:new Texture()},529,[]).bee(flower)
  const insect=flower.children[1],forward=new Vector3(),previous=new Vector3(),step=new Vector3()
  const sides=new Set()
  for(const startTime of [2.4,4.1]){
    fly(startTime,0)
    const rest=insect.position.clone()
    previous.copy(rest)
    let flight=0,backwards=0,hover=0,highest=0
    for(let frame=1;frame<=Math.round(beeDuration*60);frame++){
      const age=frame/60
      fly(startTime+age,age)
      step.subVectors(insect.position,previous)
      previous.copy(insect.position)
      // Geometry is in millimetres. Check the travel direction on the
      // moving sections, allowing a pivot while hovering or landing.
      assert.ok(step.length()<6)
      if(step.length()>1.3){
        flight++
        if(step.dot(forward.set(1,0,0).applyQuaternion(insect.quaternion))<0)backwards++
      }
      if(step.length()<.7&&insect.position.y>55)hover++
      if(age===2.5)sides.add(Math.sign(insect.position.z))
      highest=Math.max(highest,insect.position.y-rest.y)
    }
    assert.ok(highest>95&&hover>5&&flight>165&&backwards<flight*.07)
    assert.ok(rest.distanceTo(insect.position)<4)
  }
  assert.equal(sides.size,2)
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
    const mound=nest.getObjectByName('anthill')
    const rim=mound.geometry.attributes.color,vertices=mound.geometry.attributes.position
    let blended=0
    for(let j=0;j<vertices.count;j++){
      const opacity=rim.getW(j)
      if(opacity>0&&opacity<1)blended++
      if(opacity>.05)continue
      position.fromBufferAttribute(vertices,j).applyMatrix4(mound.matrixWorld)
      assert.ok(Math.abs(position.y-ground(position.x,position.z))<.015)
    }
    assert.ok(mound.material.transparent&&blended>vertices.count*.1)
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
      move({...player,photo:true})
      assert.deepEqual(a,before)
      for(let i=0;i<5;i++)move(player)
      assert.ok(before.some((v,i)=>v!==a[i]))
    }
  }
  move({x:100,z:100})
  assert.ok(get('insects').children.every(m=>!m.visible))
  bugs.dispose()
})
