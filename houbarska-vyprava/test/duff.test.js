import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from '../dist/vendor/three.module.min.js'
import {random,elevation,generate,litterAt,terrainSurface} from '../dist/ecology.js'
import {footRadius} from '../dist/mushrooms.js'
import {forestDuff} from '../dist/duff.js'
import {selectLeaves} from '../dist/vegetation-lod.js'
import {addTree} from '../dist/trees.js'

const player={x:-16,z:-25}
const trees=[[-18,-27,'buk'],[-14,-27,'smrk'],[-14,-23,'buk'],[-18,-23,'borovice']]
  .map(([x,z,type],index)=>({x,z,type,index,y:elevation(x,z),r:.34,h:16}))
const batch={pos:[],point(){},quad(){},wood(){},spray(){},add(){}}
const seed=661
const sockets=trees.map(t=>addTree(t,batch,batch,batch,random(seed^Math.imul(t.index+1,74287)),.67,{shadow(){}})[0])
function load(month,finds=[],rootsOnly=false){
  const scene=new Scene(),world={trees:rootsOnly?[]:trees,finds,rocks:[],month,seed}
  const duff=forestDuff(scene,world,{})
  for(const t of trees)duff.addTree(t,sockets[t.index])
  duff.move(player)
  return {scene,duff}
}
const leafCount=scene=>scene.children.reduce((sum,m)=>sum+m.geometry.attributes.uv.array.filter((v,i)=>i%2&&v===1).length,0)

test('Mezi kořeny zůstává u houby místo pro nůž a ruku',()=>{
  // Supply only the root sockets here, without the wider canopy layer.
  const {scene,duff}=load(10,[],true)
  assert.ok(leafCount(scene)>40)
  const p=scene.children[0].geometry.attributes.position
  const mushroom={x:p.getX(0),z:p.getZ(0),scale:1.16}
  const withFruit=load(10,[mushroom],true)
  let high=0,curl=0
  for(const m of withFruit.scene.children){
    const {position,soil,uv}=m.geometry.attributes
    for(const a of Object.values(m.geometry.attributes)){
      assert.equal(a.count,position.count)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(m.geometry.index.array.every(i=>i<position.count))
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i),h=position.getY(i)-soil.getX(i)
      assert.ok(Math.hypot(x-mushroom.x,z-mushroom.z)>.26)
      assert.ok(trees.some(t=>Math.hypot(x-t.x,z-t.z)<1.9))
      if(uv.getY(i)>=0){
        assert.ok(h>0&&h<.065)
        if(h>.012)curl++
      }
      if(h>.065)high++
    }
  }
  assert.ok(curl>50&&high>20)
  duff.dispose();withFruit.duff.dispose()
})

test('Podzimní opad je hustší, po odchodu se uvolní a po návratu má shodné tvary',()=>{
  const summer=load(6),autumn=load(11)
  assert.ok(leafCount(autumn.scene)>leafCount(summer.scene))
  const {scene,duff}=autumn
  const snapshot=()=>scene.children.map(m=>[m.geometry.attributes.position.array.slice(),m.geometry.attributes.tone.array.slice()])
  const initial=snapshot()
  let released=0
  for(const m of scene.children)m.geometry.addEventListener('dispose',()=>released++)
  duff.move({x:15,z:19})
  assert.equal(scene.children.length,0)
  assert.equal(released,initial.length)
  duff.move(player)
  assert.deepEqual(snapshot(),initial)
  duff.dispose();summer.duff.dispose()
  assert.equal(scene.children.length,0)
})

test('Opad se řídí hostitelem a měsícem, první nález je volný a zbytek se neprozradí jednotným porostem',()=>{
  const {finds}=generate(661,9)
  const summer=finds.filter(f=>litterAt(f,6)),autumn=finds.filter(f=>litterAt(f,11))
  assert.equal(litterAt(finds[0],11),null)
  assert.ok(summer.length>finds.length*.15&&autumn.length<finds.length*.65)
  assert.ok(autumn.length>summer.length)
  for(const f of autumn){
    const plan=litterAt(f,11)
    assert.equal(plan.needles,['smrk','borovice'].includes(f.host))
    assert.notEqual(f.host,'okraj')
    assert.deepEqual(plan,litterAt({...f,taken:true},11))
  }
})

test('Opad pod korunami kopíruje svah a nezávisí na poloze ani sběru hub',()=>{
  const ground=terrainSurface()
  function layer(finds){
    const scene=new Scene(),duff=forestDuff(scene,{trees,finds,rocks:[],month:9,seed},{})
    duff.move(player)
    const meshes=scene.children.map(m=>m.geometry)
    duff.dispose()
    return meshes
  }
  const empty=layer([])
  let leaves=0,needles=0
  for(const g of empty){
    const {position,soil,uv}=g.attributes
    assert.ok(g.index.array.every(i=>i<position.count))
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i),h=position.getY(i)-soil.getX(i)
      assert.ok(Math.abs(ground(x,z)-soil.getX(i))<.00001)
      assert.ok(h>0&&h<.08)
      if(uv.getY(i)>=0)leaves++
      else if(h<.005)needles++
    }
  }
  assert.ok(leaves>500&&needles>500)
  const first=empty.find(g=>g.attributes.uv.array.some(v=>v===1))
  const p=first.attributes.position,k=first.attributes.uv.array.findIndex((v,i)=>i%2&&v===1)>>1
  const f={id:'smrk',x:p.getX(k),z:p.getZ(k),scale:.7,index:3,variant:1007060775,host:'buk'}
  const positions=meshes=>meshes.map(g=>g.attributes.position.array)
  const withStem=layer([f])
  assert.deepEqual(positions(layer([{...f,taken:true}])),positions(withStem))
  for(let i=0;i<empty.length;i++){
    const a=empty[i].attributes,b=withStem[i].attributes
    // Only the position of a touching leaf may change, never the number,
    // type or colour of leaves in the surrounding stand.
    assert.deepEqual(a.tone.array,b.tone.array)
    assert.deepEqual(a.uv.array,b.uv.array)
    for(let j=0;j<a.position.count;j++){
      const radius=p=>Math.hypot(p.getX(j)-f.x,p.getZ(j)-f.z)
      if(a.uv.getY(j)>=0)assert.ok(radius(b.position)>footRadius(f)-.00001)
      if(radius(a.position)>.23)assert.equal(radius(a.position),radius(b.position))
    }
  }
})

test('Vzdálený opad používá stejné listy s menším počtem trojúhelníků',()=>{
  const {scene,duff}=load(10)
  const mesh=scene.children.find(m=>m.geometry.groups.length===2)
  const g=mesh.geometry,[near,far]=g.groups
  const {min,max}=g.boundingBox
  assert.ok(far.count>0&&far.count<near.count/3)
  const originals=new Set(g.index.array.slice(0,near.count))
  for(const i of g.index.array.slice(far.start)){
    assert.ok(originals.has(i))
    assert.ok(g.attributes.uv.getY(i)>=0)
  }
  for(const d of [0,5,8,12,8,5,0]){
    assert.equal(selectLeaves(g,{x:min.x-d,z:max.z},5,11),d<11)
    assert.equal(g.drawRange.start,d>6?near.count:0)
  }
  duff.dispose()
})
