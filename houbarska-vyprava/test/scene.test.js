import {readHands} from '../dist/glove.js'
import {shoots,thicket} from '../dist/thicket.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene} from '../dist/vendor/three.module.min.js'
import {readModels,landscape} from '../dist/details.js'
import {mossCover} from '../dist/light.js'
import {generate,collectible,distance,sign,start,moisture} from '../dist/ecology.js'
import {obstacles,walkPath,clearLine} from '../dist/walk.js'

const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))

test('Skeny jsou čitelné a vzdálené modely mají méně trojúhelníků',()=>{
  const counts={fern:4,sprigs:12,grass:11,block:6,sorrel:11,twig:3,stump:1,oldoak:1,fallen:1,timber:1}
  for(const [name,count] of Object.entries(counts)){
    assert.equal(models[name].length,count,name)
    for(const {near,far} of models[name]){
      // UV seams on the tiny twigs prevent useful simplification. They
      // disappear at 9.5 metres instead of storing a duplicate mesh.
      if(name==='twig')assert.equal(far,null)
      if(['block','stump','oldoak','fallen','timber'].includes(name))assert(far.index.count<near.index.count)
      for(const g of [near,far].filter(Boolean)){
        const p=g.attributes.position
        assert.equal(g.index.count%3,0)
        assert(g.index.array.every(i=>i<p.count))
        assert(p.data.array.every(Number.isFinite))
        assert(g.boundingSphere.radius>0&&g.boundingSphere.radius<5)
      }
    }
  }
})

test('Navigace k houbám a zpět se vyhne pařezům a ležícím kmenům',()=>{
  for(let m=6;m<=11;m++){
    const world=generate(13459*m,m),scene=new Scene()
    const detail=landscape(scene,world,{shadow(){}},{},{models,maps:{}})
    assert(detail.obstacles.length>3)
    const obs=[...obstacles(world),...detail.obstacles]
    detail.move(start,true);detail.move(start)
    detail.closeTo(start,world.finds[0])
    assert(scene.children.every(o=>o.count<=o.instanceMatrix.count))
    let p=start
    for(const target of [...world.finds.filter(collectible).filter((_,j)=>j%8===0).slice(0,6),sign]){
      const route=walkPath(p,target,obs,1.98)
      assert.ok(route,m+' / '+target.index)
      for(const q of route){
        assert(clearLine(p,q,obs,.219))
        p=q
      }
      assert(distance(p,target)<=2.01)
      detail.move(p)
    }
    detail.dispose()
  }
})

test('Vlhkost kamenů a podrostu zůstává při přesunu i změně detailu vázaná na stanoviště',()=>{
  const scene=new Scene(),world=generate(529,9)
  const detail=landscape(scene,world,{shadow(){}},{},{models,maps:{}})
  const seen=new Set()
  for(const p of [start,{x:-34.98,z:-10.73,yaw:.42},{x:12.05,z:37.93,yaw:.37},start]){
    detail.move(p)
    for(const mesh of scene.children){
      const flags=mesh.material.defines
      if(!mesh.count||!mesh.visible)continue
      assert.equal(flags.LOCAL_WETNESS,1)
      const m=mesh.instanceMatrix.array
      for(let i=0;i<mesh.count;i++){
        const wet=mesh.instanceColor.getZ(i)
        assert.ok(Math.abs(wet-moisture(m[16*i+12],m[16*i+14]))<1e-5)
        if(flags.ROCK)seen.add(wet>.6?'wet':'dry')
        if(flags.PLANT)seen.add('plant')
      }
    }
  }
  assert.deepEqual(seen,new Set(['wet','dry','plant']))
  detail.dispose()
})

test('Rukavice mají souvislý povrch a všechny polohy prstů zachovají počet vrcholů',()=>{
  const data=readFileSync(new URL('../dist/art/hands.bin',import.meta.url))
  const hands=readHands(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  for(const [i,g] of hands.entries()){
    const n=g.attributes.position.count
    assert.ok(n>35000)
    assert.equal(g.morphAttributes.position.length,i?3:1)
    assert.ok(g.index.array.every(v=>v<n))
    for(const a of [...Object.values(g.attributes),...g.morphAttributes.position,...g.morphAttributes.normal]){
      assert.equal(a.count,n);assert.ok(a.array.every(Number.isFinite))
    }
    const parent=Int32Array.from({length:n},(_,i)=>i)
    function root(v){while(parent[v]!==v){parent[v]=parent[parent[v]];v=parent[v]}return v}
    const ix=g.index.array
    for(let j=0;j<ix.length;j+=3){
      const a=root(ix[j]);parent[root(ix[j+1])]=a;parent[root(ix[j+2])]=a
    }
    assert.equal(new Set(parent.map(v=>root(v))).size,1)
  }
})

test('Podrost je opakovatelný a při pohybu zůstává v mezích připravených polí',()=>{
  for(const kind of ['grass','bilberry','sapling']){
    const a=shoots(kind,137),b=shoots(kind,137)
    assert.deepEqual(a.attributes.position.array,b.attributes.position.array)
    assert.ok(a.index.array.every(i=>i<a.attributes.position.count))
    for(const attr of Object.values(a.attributes))assert.ok(attr.array.every(Number.isFinite))
  }
  const scene=new Scene(),world=generate(123,10)
  const scrub=thicket(scene,world,{shadow(){}},{})
  for(const [x,z,yaw] of [[0,25,-.06],[15,11,.52],[-14,-10,-1.2],[15,11,3.14]]){
    scrub.move({x,z,yaw})
    assert.equal(scene.children.length,18)
    for(let i=0;i<scene.children.length;i+=2){
      const near=scene.children[i],far=scene.children[i+1]
      assert.equal(near.material.defines.LOW_DETAIL,0)
      assert.equal(far.material.defines.LOW_DETAIL,1)
      assert.ok(far.geometry.index.count<near.geometry.index.count)
      assert.ok(far.geometry.index.array.every(v=>v<far.geometry.attributes.position.count))
    }
    for(const mesh of scene.children){
      assert.ok(mesh.count>=0&&mesh.count<=mesh.instanceMatrix.count)
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    }
  }
  scrub.dispose()
})

test('Na suchém podkladu nepřibude kolem houby mech, na vlhkém se trsy obnoví',()=>{
  const world=generate(661,9),scene=new Scene()
  const dry=world.finds.find(f=>moisture(f.x,f.z)<.2)
  const wet=world.finds.find(f=>mossCover(f.x,f.z,world.month)>.9&&distance(f,dry)>5)
  assert.ok(dry&&wet)
  // Isolate both specimens from any neighbouring beds inside the draw radius.
  world.finds=[dry,wet]
  const detail=landscape(scene,world,{shadow(){}},{},{models,maps:{}})
  function sprouts(f){
    detail.closeTo(f)
    return scene.children.filter(m=>m.material.defines.MOSS)
      .map(m=>m.instanceMatrix.array.slice(0,16*m.count))
  }
  assert.equal(mossCover(dry.x,dry.z,world.month),0)
  assert.equal(mossCover(0,-8,world.month),0)
  const before=sprouts(wet)
  assert.ok(before.some(a=>a.length>0))
  assert.deepEqual(sprouts(dry),[])
  assert.deepEqual(sprouts(wet),before)
  detail.dispose()
})

test('Mladý listnáč si v dálce zachová nasazení a špičky listů včetně vrcholového výhonu',()=>{
  function endpoints(geo){
    const {position,uv}=geo.attributes,points=[]
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i)
      if((u===0||u===1)&&uv.getY(i)===0)points.push([u,position.getX(i),position.getY(i),position.getZ(i)])
    }
    return points
  }
  for(const seed of [2093,329400,53132]){
    const near=shoots('sapling',seed),far=shoots('sapling',seed,true)
    const points=endpoints(near)
    assert.ok(points.some(([u,,y])=>u===0&&y>1.35))
    assert.deepEqual(endpoints(far),points)
    assert.ok(far.index.count<near.index.count/5)
  }
})

test('Stromek přechází do dálky a zpět se stejnou polohou, velikostí a barvou',()=>{
  const scene=new Scene(),scrub=thicket(scene,generate(123,10),{shadow(){}},{})
  scrub.move({x:0,z:25,yaw:0})
  const near=scene.children.find(m=>m.material.defines.SAPLING&&!m.material.defines.LOW_DETAIL&&m.count)
  const far=scene.children[scene.children.indexOf(near)+1]
  const matrix=near.instanceMatrix.array.slice(0,16),colour=near.instanceColor.array.slice(0,3)
  function present(m){
    for(let i=0;i<m.count;i++){
      if(!matrix.every((v,j)=>m.instanceMatrix.array[i*16+j]===v))continue
      assert.deepEqual(m.instanceColor.array.slice(i*3,i*3+3),colour)
      return true
    }
    return false
  }
  const split=near.material.uniforms.range.value.x
  for(const d of [6,split,38,split,6]){
    scrub.move({x:matrix[12],z:matrix[14]+d,yaw:0})
    assert.equal(present(near),d<=split)
    assert.equal(present(far),d>=split)
  }
  scrub.dispose()
})
