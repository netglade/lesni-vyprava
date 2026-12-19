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
import {Scene,PerspectiveCamera,PlaneGeometry,MeshBasicMaterial} from '../dist/vendor/three.module.min.js'

test('Zaměřovač vyžaduje viditelný povrch houby a nevybírá blízké prázdné pixely',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(65,1,.028,96)
  const f=generate(661,9).finds[0]
  const stand=orchard(scene,{finds:[f]},random(192),new PlaneGeometry(),new MeshBasicMaterial())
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
  assert.equal(picker.at(),f)
  visible=false
  assert.equal(picker.at(),null)
  visible=true
  // Bisect the silhouette, then move one physical pixel across its edge.
  let hit=0,miss=.5
  for(let i=0;i<12;i++){
    const x=(hit+miss)*.5
    if(picker.at(x))hit=x
    else miss=x
  }
  assert.ok(hit>0&&hit<.24)
  assert.equal(picker.at(hit),f)
  const probes=tests
  assert.equal(picker.at(hit+2/1280),null)
  assert.equal(tests,probes)
  camera.position.z+=3.5;camera.lookAt(focus);camera.updateMatrixWorld()
  assert.equal(picker.at(),null)
  assert.equal(picker.at(0,0,8),f)
  f.taken=true
  assert.equal(picker.at(0,0,8),null)
  stand.dispose()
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
