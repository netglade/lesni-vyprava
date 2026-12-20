import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {area,clearing,distance,district,generate,glen,moisture,pathDist,radius,start,terrainSurface} from '../dist/ecology.js'
import {antPath,insectCover,insectHabitats} from '../dist/insect-habitats.js'
import {insects} from '../dist/insects.js'
import {insectModels} from '../dist/insect-models.js'
import {colonyWorkers} from '../dist/ant-workers.js'
import {clearLine,obstacles} from '../dist/walk.js'
import {landscape,readModels} from '../dist/details.js'
import {Scene,Texture,Vector3} from '../dist/vendor/three.module.min.js'

function checkPopulation(sites,month){
  const count=kind=>sites.filter(s=>s.kind===kind).length
  const expected=month<=9?[8,4,10,6]:month===10?[2,2,6,4]:[0,0,6,2]
  assert.deepEqual(['butterfly','bee','beetle','midges'].map(count),expected)
  assert.ok(count('nest')>=2&&count('nest')<=3)
  const swarms=sites.filter(s=>s.kind==='midges')
  const added=swarms.slice(swarms.length/2)
  for(const s of added){
    assert.ok(moisture(s.x,s.z)>.61)
    assert.ok(!['Březový háj','Vlhký žleb'].includes(district(s.x,s.z)))
    assert.ok(pathDist(s.x,s.z)<1.8)
  }
}

test('Počty hmyzu se mění s měsícem, sběr stanoviště neposouvá',()=>{
  const keys=new Set(),colonies=new Set()
  for(const seed of [0,42,529,5347,71,8836]){
    const world=generate(seed,9),{sites}=insectHabitats(world)
    world.finds[0].taken=true
    assert.deepEqual(insectHabitats(world).sites,sites)
    checkPopulation(sites,9)
    colonies.add(sites.filter(s=>s.kind==='nest').length)
    keys.add(sites.find(s=>s.kind==='nest').x)
    for(const s of sites){
      assert.ok(Math.hypot(s.x,s.z)<radius-2&&distance(s,start)>3.8)
      for(const q of sites)if(s!==q){
        if(s.kind===q.kind&&s.kind!=='bee')assert.ok(distance(s,q)>s.range+q.range)
        if(s.kind!==q.kind||s.kind==='bee')assert.ok(distance(s,q)>5)
      }
      if(s.kind==='bee'){
        assert.ok(s.range>=7.8&&clearing(s.x,s.z)<7.9&&pathDist(s.x,s.z)>.65)
        assert.ok(s.flowers.length>=2)
        for(const a of s.flowers)for(const b of s.flowers)if(a!==b)assert.ok(distance(a,b)>=1&&distance(a,b)<=2)
      }
      if(s.kind==='butterfly')assert.ok(pathDist(s.x,s.z)<.01)
      if(s.kind==='beetle')assert.ok(pathDist(s.x,s.z)<.28&&area(s.x,s.z)!=='okraj')
      if(s.kind==='midges')assert.ok(glen(s.x,s.z)>.35||moisture(s.x,s.z)>.61)
    }
  }
  assert.equal(keys.size,6)
  assert.deepEqual(colonies,new Set([2,3]))
  for(const month of [6,7,8,10,11])checkPopulation(insectHabitats(generate(5347,month)).sites,month)
})

test('Další hmyz zachová polohy původních motýlů a rojů i počet dělnic',()=>{
  const {sites}=insectHabitats(generate(529,9))
  const butterflies=sites.filter(s=>s.kind==='butterfly')
  // Reference locations and population before the longer routes.
  assert.deepEqual(butterflies.map(s=>[+s.x.toFixed(5),+s.z.toFixed(5)]),[
    [-1.49761,8.79023],[24.87653,6.50740],[-6.64337,-32.86506],[7.62936,42.46600],
    [-34.11438,7.92678],[41.39704,-9.40005],[37.82447,-22.65645],[-17.47159,2.37521]
  ])
  assert.equal(colonyWorkers(sites.find(s=>s.kind==='nest')).workers.length,155+36)
  assert.ok(sites.filter(s=>s.kind==='bee'&&pathDist(s.x,s.z)<1.9).length>=2)
  const swarms=sites.filter(s=>s.kind==='midges')
  assert.deepEqual(swarms.slice(0,3).map(s=>[+s.x.toFixed(5),+s.z.toFixed(5)]),[
    [-36.02301,-4.52082],[-25.19772,1.63813],[-8.83242,5.47883]
  ])
  assert.ok(swarms.some(s=>pathDist(s.x,s.z)<.2))
})

test('Proud mravenců vede souvisle z pěšiny k jehličnanu a projde jím hráč i mezi kládami',()=>{
  const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
  const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  let crossings=0,logs=0
  for(const seed of [529,624,181]){
    const world=generate(seed,9),growth=insectCover()
    const detail=landscape(new Scene(),world,{shadow(){}},{},{models,maps:{}},growth)
    const {sites}=insectHabitats(world,detail.occupied,growth,detail.hosts),barriers=[...obstacles(world),...detail.obstacles]
    checkPopulation(sites,9)
    for(const s of sites.filter(s=>s.bark)){
      logs++
      assert.ok(s.span>.14&&s.bark.every(Number.isFinite))
      assert.ok(detail.hosts.some(h=>h.key==='timber'&&distance(h,s)<1.1))
    }
    const colonies=sites.filter(s=>s.kind==='nest')
    for(const a of colonies)for(const b of colonies)if(a!==b)assert.ok(distance(a,b)>32)
    for(const s of colonies){
      assert.ok(world.trees.some(t=>['borovice','smrk'].includes(t.type)&&distance(s,t)<2.1))
      assert.ok(moisture(s.x,s.z)<=.62&&pathDist(s.x,s.z)>2)
      let p=antPath(s,1)
      const edge=pathDist(p.x,p.z)
      assert.ok(edge<.001||edge>=.84)
      if(edge>=.84)crossings++
      assert.ok(distance(p,s)>3&&distance(p,s)<7.2)
      let closest=edge
      for(let j=99;j>=0;j--){
        const q=antPath(s,j/100)
        closest=Math.min(closest,pathDist(q.x,q.z))
        assert.ok(clearLine(p,q,barriers,.26))
        assert.ok(world.finds.every(f=>distance(f,q)>.32))
        p=q
      }
      assert.ok(closest<.06)
      assert.equal(distance(p,s),0)
    }
    detail.dispose()
  }
  assert.ok(crossings>0&&logs>0)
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

test('Čmelák letí hlavou napřed, prolétne kolem hráče a dosedá na různé květy',()=>{
  const root=new Scene(),scale=.00113
  const site={x:0,z:0,phase:1,flowers:[{x:0,z:0},{x:1.55,z:0},{x:.74,z:1.2}]}
  const fly=insectModels({babocka:new Texture()},529,[]).bee(root,()=>0,scale,site)
  const state={player:{x:.83,z:.63,yaw:0},dt:1/60}
  const forward=new Vector3(),previous=new Vector3(),step=new Vector3(),landed=new Set()
  let flight=0,backwards=0,hover=0,passed=false
  for(let frame=0;frame<1200;frame++){
    const insect=fly(frame/60,0,state)
    const p=insect.position.clone().multiplyScalar(scale)
    step.subVectors(p,previous)
    previous.copy(p)
    assert.ok(step.length()<.04)
    if(step.length()>.004){
      flight++
      if(step.dot(forward.set(1,0,0).applyQuaternion(insect.quaternion))<0)backwards++
    }
    if(!state.air)landed.add(site.flowers.findIndex(f=>distance(f,p)<.01))
    if(step.length()<.0015&&p.y>.05)hover++
    if(p.y>.45&&distance(p,state.player)<.75)passed=true
  }
  assert.ok(passed&&hover>5&&flight>200&&backwards<flight*.07)
  assert.deepEqual(landed,new Set([0,1,2]))
})

test('Chrobák přejde mezi kraji pěšiny a drží se povrchu oběma směry',()=>{
  const root=new Scene(),scale=.00138,site={phase:0,span:1.23}
  const base=(x,z)=>.16*x-.13*z
  const move=insectModels({babocka:new Texture()},529,[]).beetle(root,base,scale)
  const xs=[]
  for(let i=0;i<400;i++){
    const walk=i/10
    const bug=move(walk,100,{walk,site})
    const {x,y,z}=bug.position
    assert.ok(Math.abs(y-base(x,z)-.6)<.01)
    xs.push(x*scale)
  }
  assert.ok(Math.min(...xs)<-1&&Math.max(...xs)>1)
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
  // Approach sideways. The two halves must move either side of the
  // walker, then re-form the same swarm with all twenty midges.
  const swarm=sites.find(p=>p.kind==='midges')
  const flies=get('midges').children[0].children[0]
  function spread(){
    const xs=[]
    assert.equal(flies.count,40)
    for(let i=0;i<flies.count;i+=2){
      position.fromArray(flies.instanceMatrix.array,i*16+12).applyMatrix4(flies.matrixWorld)
      xs.push(position.x-swarm.x)
    }
    return xs
  }
  const walker={...swarm,z:swarm.z+1.4,yaw:Math.PI/2}
  move(walker)
  assert.ok(spread().every(x=>Math.abs(x)<.2))
  walker.z=swarm.z+.9
  for(let i=0;i<12;i++)move(walker)
  assert.ok(spread().filter(x=>x<-.17).length>=8&&spread().filter(x=>x>.17).length>=8)
  for(let i=0;i<60;i++)move(walker)
  assert.ok(spread().every(x=>Math.abs(x)<.2))
  for(const site of sites){
    move(site)
    scene.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
    if(site.kind==='midges'){
      assert.ok(get('midges').visible)
      assert.equal(distance(get('midges').position,site),0)
    }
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
