import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {generate,random,radius,nursery,pathDist,loopRadius,district,elevation} from '../dist/ecology.js'
import {sight} from '../dist/aim.js'
import {orchard} from '../dist/fruit.js'
import {brackets} from '../dist/brackets.js'
import {addTree} from '../dist/trees.js'
import {walkPath,obstacles,clearLine} from '../dist/walk.js'
import {sign,distance,collectible} from '../dist/ecology.js'
import {horizon} from '../dist/horizon.js'
import {landscape,readModels} from '../dist/details.js'
import {warmFauna} from '../dist/forest.js'
import {groundFiltering} from '../dist/forest-assets.js'
import {Scene,PerspectiveCamera,Mesh,PlaneGeometry,LOD,Group} from '../dist/vendor/three.module.min.js'

test('Filtry půdy se mění jen při přechodu mezi chůzí a detailem, bez nových textur',()=>{
  const uniforms={},bindings=new Map(),settings=new Map()
  for(const name of ['ground','moss','litter','trail','needles','fibreMap','groundN','trailN','needlesN','bark']){
    uniforms[name]={value:Object.freeze({name,anisotropy:name==='fibreMap'?6:4})}
  }
  let bound,calls=0
  const gl={TEXTURE0:0,TEXTURE_2D:1,texParameterf(target,key,value){
    assert.equal(target,1);assert.equal(key,2)
    settings.set(bound,value);calls++
  }}
  const renderer={
    capabilities:{getMaxAnisotropy:()=>8},
    getContext:()=>gl,extensions:{get:()=>({TEXTURE_MAX_ANISOTROPY_EXT:2})},
    properties:bindings,
    initTexture(t){assert.ok(!bindings.has(t));bindings.set(t,{__webglTexture:t.name})},
    state:{
      activeTexture(unit){assert.equal(unit,gl.TEXTURE0)},
      bindTexture(target,handle){assert.equal(target,gl.TEXTURE_2D);bound=handle},
      unbindTexture(){bound=null}
    }
  }
  const filter=groundFiltering(renderer,uniforms)
  filter(true);filter(true)
  assert.equal(calls,9)
  assert.equal(bound,null)
  assert.equal(settings.has('bark'),false)
  for(const [name,value] of settings)assert.equal(value,name.endsWith('N')?1:2)
  filter(false);filter(false)
  assert.equal(calls,18)
  for(const [name,value] of settings)assert.equal(value,uniforms[name].value.anisotropy)
  filter(true)
  assert.equal(settings.get('fibreMap'),2)
  const unsupported=groundFiltering({capabilities:{getMaxAnisotropy:()=>0}},uniforms)
  unsupported(true);unsupported(false)
  assert.equal(calls,27)
})

test('Příprava hmyzu vykreslí oba stupně detailu a obnoví stav i po chybě',async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),group=new Group(),lod=new LOD()
  const near=new Mesh(),far=new Mesh()
  lod.addLevel(near,0);lod.addLevel(far,3)
  scene.add(group);group.add(lod)
  group.visible=false;near.visible=false;far.frustumCulled=false
  for(const fail of [false,true]){
    let compiled=false,drawn=false
    const renderer={
      async compileAsync(root,eye,world){
        assert.equal(root,group);assert.equal(eye,camera);assert.equal(world,scene)
        await Promise.resolve()
        compiled=true
      },
      render(){
        assert.ok(compiled&&group.visible&&near.visible&&far.visible)
        assert.ok(!lod.autoUpdate&&!near.frustumCulled&&!far.frustumCulled)
        drawn=true
        if(fail)throw Error('test render')
      }
    }
    const result=warmFauna(renderer,scene,camera,[group])
    if(fail)await assert.rejects(result,/test render/)
    else await result
    assert.ok(drawn&&lod.autoUpdate&&!group.visible&&!near.visible&&far.visible)
    assert.ok(near.frustumCulled&&!far.frustumCulled)
  }
})

test('Zaměřovač respektuje viditelnost, dosah a okraj zvětšené oblasti houby',async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(65,1,.028,96)
  const f=generate(661,9).finds[0]
  const stand=orchard(scene,{finds:[f]},random(192))
  camera.position.set(f.x,elevation(f.x,f.z)+.74,f.z+1.23)
  stand.move(camera.position);scene.updateMatrixWorld()
  let visible=true,tests=0
  const picker=sight(stand.items,camera,(u,v,d)=>{
    tests++
    assert(u>0&&u<1&&v>0&&v<1&&d>0)
    return visible
  })
  const focus=picker.aimAt(f)
  camera.lookAt(focus);camera.updateMatrixWorld()
  assert.equal(await picker.at(),f)
  visible=false
  assert.equal(await picker.at(),null)
  visible=true
  // Bisect the expanded silhouette, then move one pixel beyond it.
  let hit=0,miss=.5
  for(let i=0;i<12;i++){
    const x=(hit+miss)*.5
    if(await picker.at(x))hit=x
    else miss=x
  }
  assert.ok(hit>0&&hit<.24)
  assert.equal(await picker.at(hit),f)
  const probes=tests
  assert.equal(await picker.at(hit+2/1280),null)
  assert.equal(tests,probes)
  camera.position.z+=3.5;camera.lookAt(focus);camera.updateMatrixWorld()
  assert.equal(await picker.at(),null)
  assert.equal(await picker.at(0,0,8),f)
  f.taken=true
  assert.equal(await picker.at(0,0,8),null)
  stand.dispose()
})

test('Oblast zásahu je dvakrát širší i vyšší a kontroluje viditelnost na skutečném povrchu',async()=>{
  const camera=new PerspectiveCamera(90,2,.028,96)
  const mesh=new Mesh(new PlaneGeometry(.4,.4))
  mesh.geometry.computeBoundingBox()
  const f={x:0,z:-2}
  let visible=true,probe
  const picker=sight([{f,root:mesh,model:{visible:true,children:[mesh]}}],camera,(u,v,d)=>{
    probe={u,v,d}
    return visible
  })
  for(const z of [-2,-3]){
    f.z=mesh.position.z=z
    mesh.updateMatrixWorld()
    const height=.2/-z,width=height/camera.aspect
    assert.equal(await picker.at(1.9*width,0),f)
    assert.ok(Math.abs(probe.u-(.5+.95*width/2))<1e-6)
    assert.equal(probe.d,-z)
    assert.equal(await picker.at(0,1.9*height),f)
    assert.equal(await picker.at(2.1*width,0),null)
    assert.equal(await picker.at(0,2.1*height),null)
    visible=false
    assert.equal(await picker.at(1.5*width,0),null)
    visible=true
  }
  mesh.geometry.dispose()
})

test('Přímý zásah má přednost a při překryvu okrajů vyhraje bližší střed',async()=>{
  const camera=new PerspectiveCamera(90,1,.028,96)
  const geometry=new PlaneGeometry(.4,.4)
  geometry.computeBoundingBox()
  function item(x){
    const mesh=new Mesh(geometry)
    mesh.position.set(x,0,-2);mesh.updateMatrixWorld()
    return {f:{x,z:-2},root:mesh,model:{visible:true,children:[mesh]}}
  }
  const left=item(0),right=item(.5)
  for(const items of [[left,right],[right,left]]){
    const picker=sight(items,camera,()=>true)
    assert.equal(await picker.at(.09),left.f)
    assert.equal(await picker.at(.11),left.f)
    assert.equal(await picker.at(.14),right.f)
    assert.equal(await picker.at(.17),right.f)
  }
  // The left centre is closer, but the wider right cap is hit directly.
  right.root.scale.x=1.5
  right.root.updateMatrixWorld()
  assert.equal(await sight([left,right],camera,()=>true).at(.11),right.f)
  geometry.dispose()
})

test('Zaměřovač nečeká na grafiku a výběr ověří viditelnost nezávisle',async()=>{
  const camera=new PerspectiveCamera(90,1,.028,96)
  const mesh=new Mesh(new PlaneGeometry(.4,.4))
  mesh.geometry.computeBoundingBox()
  mesh.position.z=-2;mesh.updateMatrixWorld()
  const f={x:0,z:-2},queries=[]
  const picker=sight([{f,root:mesh,model:{visible:true,children:[mesh]}}],camera,
    ()=>new Promise(resolve=>queries.push(resolve)))
  assert.equal(picker.hover(),null)
  camera.position.z=.1;camera.updateMatrixWorld()
  assert.equal(picker.hover(),null)
  assert.equal(queries.length,1)
  queries.shift()(true);await Promise.resolve()
  // Moving forward or backward on the same cap must not flicker.
  assert.equal(picker.hover(),f)
  const selection=picker.at()
  assert.equal(queries.length,2)
  queries.pop()(false)
  assert.equal(await selection,null)
  // Leave and re-enter before the previous hover result arrives.
  camera.position.x=1;camera.updateMatrixWorld()
  assert.equal(picker.hover(),null)
  camera.position.x=0;camera.updateMatrixWorld()
  assert.equal(picker.hover(),null)
  queries.shift()(true);await Promise.resolve()
  assert.equal(picker.hover(),null)
  queries.shift()(true);await Promise.resolve()
  assert.equal(picker.hover(),f)
  const late=picker.at()
  f.taken=true
  queries.pop()(true)
  assert.equal(await late,null)
  assert.equal(picker.hover(),null)
  mesh.geometry.dispose();mesh.material.dispose()
})

test('Okruh, nízké porosty a původní uložené nálezy zůstávají na svém místě',()=>{
  const world=generate(661,9)
  assert.equal(radius,56)
  assert.equal(district(-18,35),'Mlazina')
  assert.equal(district(29,-30),'Mlazina')
  assert.equal(district(-37,-13),'Vlhký žleb')
  assert.equal(district(40,10),'Borový hřbet')
  for(let i=0;i<360;i++){
    const a=i*Math.PI/180,r=loopRadius(a)
    assert(pathDist(r*Math.cos(a),r*Math.sin(a))<.0001)
    assert(r<radius-4&&r>37)
  }
  assert(world.trees.filter(t=>nursery(t.x,t.z)>.5&&t.h<9).length>20)
  assert(world.finds.filter(f=>Math.hypot(f.x,f.z)>35).length>90)
  assert(world.rocks.every(t=>pathDist(t.x,t.z)>=1))
  assert.equal(world.finds[0].variant,1071897197)
  assert.equal(world.finds[101].variant,1000685410)
  assert.equal(world.finds[101].weight,76)
})

test('Choroše přiléhají k podkladu, mají póry i klenbu a nelze je sebrat',()=>{
  const world=generate(661,9),fungi=brackets(world.seed),scene=new Scene()
  const b={pos:[],quad(){},point(){},wood(){},spray(){},add(){},shadow(){}}
  for(const t of world.trees){
    const rings=addTree(t,b,b,b,random(world.seed^Math.imul(t.index+1,74287)),.33,b)
    const n=fungi.sites.length
    fungi.onTree(t,rings)
    for(const {p,kind} of fungi.sites.slice(n)){
      assert(Math.abs(Math.hypot(p.x-t.x,p.z-t.z)-t.r)<.35)
      if(kind==='birch')assert.equal(t.type,'briza')
      if(kind==='hoof')assert(['buk','briza','dub'].includes(t.type))
      if(kind==='belted')assert(['borovice','smrk'].includes(t.type))
    }
  }
  const bytes=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
  const models=readModels(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  const objects=landscape(scene,world,b,{},{models,maps:{}})
  fungi.onWood(objects.hosts)
  const barriers=[...obstacles(world),...objects.obstacles]
  const outer=world.finds.filter(f=>collectible(f)&&Math.hypot(f.x,f.z)>47)
  assert(outer.length>6)
  for(const candidate of outer.filter((_,i)=>i%4===0)){
    const there=walkPath(sign,candidate,barriers,1.98)
    assert(there?.length)
    assert(distance(there.at(-1),candidate)<=1.98)
    let p=there.at(-1)
    const back=walkPath(p,sign,barriers,2.4)
    assert(back?.length)
    for(const step of back){
      assert(clearLine(p,step,barriers,.219))
      p=step
    }
    assert(distance(p,sign)<=2.4)
  }
  assert.deepEqual(new Set(fungi.sites.map(s=>s.kind)),new Set(['birch','hoof','belted','turkey']))
  for(const s of fungi.sites){
    if(s.kind==='turkey')assert(['oldoak','fallen','timber','stump'].includes(s.host))
    assert(s.p.y>elevation(s.p.x,s.p.z))
  }
  const meshes=fungi.mesh(scene,{})
  for(const m of meshes){
    const g=m.geometry
    assert(g.attributes.position.array.every(Number.isFinite))
    assert(g.attributes.normal.array.every(Number.isFinite))
    assert(g.index.array.every(i=>i<g.attributes.position.count))
    assert(g.attributes.normal.getY(0)>.55)
    assert(g.attributes.normal.getY(g.attributes.position.count-1)<-.55)
    const hits=[];m.raycast(null,hits);assert.deepEqual(hits,[])
  }
  objects.dispose()
})

test('Vzdálený les nikdy nevytváří řadu samostatných kmenů',()=>{
  const world=generate(661,9)
  let count=0,last
  const group=(x,z)=>{
    if(last)assert(last.crown>0&&last.wood>0)
    assert(Math.hypot(x,z)>=radius+11)
    assert(Math.max(Math.abs(x),Math.abs(z))<=120)
    count++
    const state=last={crown:0,wood:0}
    const crown={pos:[],point(){state.crown++},quad(){},spray(){state.crown++}}
    return {wood:{pos:[],quad(){},point(){state.wood++},wood(){state.wood++}},crown}
  }
  horizon(group,world,random(world.seed^3789))
  assert(last.crown>0&&last.wood>0)
  assert(count>1850)
})
