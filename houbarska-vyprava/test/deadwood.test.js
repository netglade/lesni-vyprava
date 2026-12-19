import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Matrix4,Scene} from '../dist/vendor/three.module.min.js'
import {readModels,landscape} from '../dist/details.js'
import {brackets} from '../dist/brackets.js'
import {insectCover,insectHabitats,antPath} from '../dist/insect-habitats.js'
import {regrowth} from '../dist/regrowth.js'
import {deadwood,woodAge,logMoss,settleLogs} from '../dist/deadwood.js'
import {generate,pathDist,start,sign,distance,collectible} from '../dist/ecology.js'
import {obstacles,walkPath,clearLine} from '../dist/walk.js'

const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))

test('Vývraty nechají volné pěšiny i stanoviště hub a choroše zůstanou přichycené',()=>{
  const world=generate(5347,9,2),scene=new Scene(),shade={shadow(){}}
  const cover=insectCover()
  const objects=landscape(scene,world,shade,{},{models,maps:{}},cover)
  const fungi=brackets(world.seed);fungi.onWood(objects.hosts)
  const before=objects.obstacles.length
  const living=structuredClone(world.trees),finds=structuredClone(world.finds)
  const growth=[]
  settleLogs(objects.hosts,fungi.sites)
  const {sites}=insectHabitats(world,objects.occupied,cover,objects.hosts)
  const plan=regrowth(world,objects.hosts,sites)
  deadwood(scene,world,objects,{add(p,n,size){growth.push({p,n,size})}},shade,{},{},plan,sites)
  assert.deepEqual(world.trees,living)
  assert.deepEqual(world.finds,finds)
  const roots=objects.hosts.filter(h=>h.uprooted)
  assert.ok(roots.length>0&&roots.length<objects.hosts.length*.1)
  assert.equal(objects.obstacles.length-before,2*roots.length)
  for(const p of objects.obstacles.slice(before)){
    assert.ok(pathDist(p.x,p.z)>p.r+.69)
    assert.ok(world.finds.every(f=>distance(f,p)>p.r+.32))
  }
  assert.ok(objects.hosts.some(h=>h.snag))
  assert.ok(objects.hosts.some(h=>h.fan>=3))
  assert.ok(growth.length>0)
  for(const {p,n,size} of growth){
    assert.ok(size>0&&size<.2&&Math.abs(n.length()-1)<1e-5)
    assert.ok(fungi.sites.every(q=>q.p.distanceTo(p)>q.r+size*.7))
  }
  const traced=brackets(world.seed);traced.onWood(objects.hosts)
  assert.deepEqual(traced.sites,fungi.sites)
  const meshes=scene.children.filter(m=>m.name==='Mrtvé dřevo')
  assert.ok(meshes.length>0)
  for(const {geometry:g} of meshes){
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
  }
  const obs=[...obstacles(world),...objects.obstacles]
  for(const nest of sites.filter(s=>s.kind==='nest')){
    for(let i=0;i<48;i++)assert.ok(clearLine(antPath(nest,i/48),antPath(nest,(i+1)/48),obs,.26))
  }
  let p=start
  for(const goal of [...world.finds.filter(collectible).filter((_,i)=>i%24===0),sign]){
    const route=walkPath(p,goal,obs,1.98)
    assert.ok(route)
    for(const q of route){
      assert.ok(clearLine(p,q,obs,.219))
      p=q
    }
    assert.ok(distance(p,goal)<2.01)
  }
  objects.dispose()
})

test('Stupeň rozkladu se při opakovaném načtení výpravy nemění',()=>{
  const ages=Array.from({length:80},(_,i)=>woodAge(5347,i*.4,13))
  assert.ok(ages.every((age,i)=>age>=0&&age<=1&&age===woodAge(5347,i*.4,13)))
  assert.ok(ages.some(a=>a<.2)&&ages.some(a=>a>.8))
})

test('Čerstvé kmeny zůstávají i ve vlhku bez mechu, na starším dřevě ho přibývá',()=>{
  assert.equal(logMoss(0),0)
  assert.equal(logMoss(.35),0)
  assert.ok(logMoss(.45)>0&&logMoss(.45)<logMoss(.6))
  assert.equal(logMoss(.8),1)
  assert.equal(logMoss(1),1)
  const world={seed:5347,trees:[],rocks:[],finds:[]},plan={conifers:[],saplings:[]}
  function mats(key,age){
    const x=-4.3,z=19.7,mat=new Matrix4().makeTranslation(x,0,z)
    const host={x,z,key,mat,age,s:.7,geometry:models[key][0].near,shelves:[]}
    const objects={hosts:[host],occupied:{near:()=>true}}
    let count=0
    deadwood(new Scene(),world,objects,{add(){count++}},{shadow(){}},{},{},plan,[])
    return count
  }
  for(const key of ['timber','fallen']){
    assert.equal(mats(key,.35),0)
    assert.ok(mats(key,.8)>0)
  }
})
