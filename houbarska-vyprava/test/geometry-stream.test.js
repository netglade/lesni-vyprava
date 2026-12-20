import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Worker} from 'node:worker_threads'
import * as T from '../dist/vendor/three.module.min.js'
import {geometryStream} from '../dist/geometry-stream.js'
import {orchard} from '../dist/fruit.js'
import {forestDuff} from '../dist/duff.js'
import {random,generate,terrainSurface} from '../dist/ecology.js'
import {sever} from '../dist/mushrooms.js'

// Run the actual module under structured clone and transferable buffer
// semantics. Only the event API differs between Node and a browser worker.
function spawn(){
  const url=new URL('../dist/forest-worker.js',import.meta.url)
  const code=`
    import {parentPort} from 'node:worker_threads'
    globalThis.self={postMessage:(data,buffers)=>{
      parentPort.postMessage(data,buffers)
      if(buffers.some(buffer=>buffer.byteLength))throw Error('buffer was cloned')
    }}
    await import(${JSON.stringify(url.href)})
    parentPort.on('message',data=>self.onmessage({data}))
  `
  const thread=new Worker(new URL('data:text/javascript,'+encodeURIComponent(code)))
  const worker={postMessage:data=>thread.postMessage(data),terminate:()=>thread.terminate()}
  thread.on('message',data=>worker.onmessage({data}))
  thread.on('error',error=>worker.onerror(error))
  return worker
}

function sameGeometry(g,ref){
  assert.deepEqual(g.groups,ref.groups)
  assert.deepEqual(g.userData,ref.userData)
  assert.deepEqual(g.boundingBox,ref.boundingBox)
  assert.deepEqual(g.boundingSphere,ref.boundingSphere)
  assert.deepEqual(g.index.array,ref.index.array)
  assert.deepEqual(Object.keys(g.attributes),Object.keys(ref.attributes))
  for(const [key,a] of Object.entries(g.attributes)){
    const b=ref.attributes[key]
    assert.equal(a.normalized,b.normalized)
    assert.equal(a.itemSize,b.itemSize)
    assert.deepEqual(a.array,b.array)
  }
}

test('Worker zachová houby, řez, listí, jehličí i kontakty u kamenů při obnovení výpravy',async t=>{
  const {x,z}=generate(661,9).finds[0]
  const p={x,z},trees=['smrk','briza'].map((type,i)=>({x:x+2*i-1,z:z-.9,r:.29,h:17,type}))
  const finds=generate(661,9).finds.slice(0,3).map((f,i)=>({...f,x:x+i*.38,z,taken:i===2}))
  const world={trees,finds,rocks:[],seed:661,month:9}
  const geometry=new T.BoxGeometry(.8,.52,.41),ground=terrainSurface()
  function setup(streamed){
    const scene=new T.Scene()
    const fruit=orchard(new T.Scene(),world,random(75),{},streamed)
    const duff=forestDuff(scene,world,{},null,streamed)
    for(const offset of [-.8,1.2]){
      const mat=new T.Matrix4().makeRotationY(.13).setPosition(x+offset,ground(x+offset,z),z)
      duff.addObstacle({x:x+offset,z,geometry,mat,key:'block'})
    }
    duff.addObstacle({x,z,key:'stick',chain:[p,{x:x+.7,z:z+.5}],r:.019})
    t.after(()=>{fruit.dispose();duff.dispose()})
    return {scene,fruit,duff}
  }
  const ref=setup(false),current=setup(true)
  const stream=geometryStream(current.fruit,current.duff,p,spawn)
  t.after(()=>stream.dispose())
  await stream.ready
  for(const {fruit,duff} of [ref,current]){
    fruit.move(p);duff.move(p)
  }
  for(const [i,it] of current.fruit.items.entries()){
    const other=ref.fruit.items[i]
    assert.equal(it.root.visible,true)
    if(i===2){assert.equal(it.model,null);sameGeometry(it.base.geometry,other.base.geometry);continue}
    const mesh=it.model.children[0],source=other.model.children[0]
    sameGeometry(mesh.geometry,source.geometry)
    assert.deepEqual(mesh.material.map(m=>m.roughness),source.material.map(m=>m.roughness))
    assert.deepEqual(it.profile,other.profile)
    const foot=it.foot
    it.cut();other.cut();sever(it.model);sever(other.model)
    assert.equal(it.base.geometry,foot)
    sameGeometry(it.base.geometry,other.base.geometry)
    sameGeometry(mesh.geometry,source.geometry)
    finds[i].taken=true
  }
  current.fruit.move(p)
  assert.ok(current.fruit.items.every(it=>it.base&&!it.model))
  const ordered=scene=>scene.children.map(m=>m.geometry).sort((a,b)=>a.boundingBox.min.x-b.boundingBox.min.x)
  const a=ordered(current.scene),b=ordered(ref.scene)
  assert.ok(a.length>0)
  assert.equal(a.length,b.length)
  a.forEach((g,i)=>sameGeometry(g,b[i]))
  assert.deepEqual(current.duff.contact.seams.value.image.data,ref.duff.contact.seams.value.image.data)
  assert.ok(geometry.index.array.byteLength>0)
})

test('Otočka zahodí staré výsledky, fronta je omezená a dočerpe se i po zastavení',async()=>{
  const jobs=[],attached=[],seen=new Set()
  const worker={postMessage(data){if(data.id)jobs.push(data)},terminate(){this.closed=true}}
  const reply=job=>worker.onmessage({data:{id:job.id,result:job.tile}})
  const p={x:0,z:0}
  const fruit={plan(){}}
  const duff={
    source:()=>({tiles:new Map()}),
    plan(p,ahead,offer){
      if(!p.x)return
      for(let i=49;i>=0;i--){
        const key=p.x*100+i
        if(!seen.has(key))offer(key,i,{tile:key},value=>{seen.add(value);attached.push(value)})
      }
    }
  }
  const stream=geometryStream(fruit,duff,p,()=>worker)
  await stream.ready
  stream.move({x:1,z:0})
  assert.deepEqual(jobs.map(j=>j.tile),[100,101,102,103])
  reply(jobs.shift())
  stream.move({x:-1,z:0})
  while(jobs.length)reply(jobs.shift())
  assert.equal(attached.length,0)
  for(let i=0;i<60&&attached.length<50;i++){
    stream.move({x:-1,z:0})
    assert.ok(jobs.length<=4)
    while(jobs.length)reply(jobs.shift())
  }
  assert.deepEqual(attached,Array.from({length:50},(_,i)=>i-100))
  stream.move({x:2,z:0})
  stream.dispose()
  assert.ok(worker.closed)
  while(jobs.length)reply(jobs.shift())
  assert.equal(attached.length,50)
})

test('Předstih sleduje trasu i chůzi pozpátku a nemění dohled při otočení',async()=>{
  const ahead=[]
  const fruit={plan(p,q){ahead.push(q)}}
  const duff={source:()=>({}),plan(){}}
  const stream=geometryStream(fruit,duff,{x:0,z:0},()=>({postMessage(){},terminate(){}}))
  await stream.ready
  stream.move({x:0,z:0},[{x:3,z:0},{x:3,z:-16}])
  assert.deepEqual(ahead.at(-1),{x:3,z:-8})
  stream.move({x:0,z:1,yaw:0})
  assert.deepEqual(ahead.at(-1),{x:0,z:12})
  stream.move({x:0,z:1,yaw:Math.PI})
  assert.equal(ahead.length,3)
  stream.dispose()
})

test('Houba připravená 30 m před hráčem se ukáže až u 19 m a přežije obrat',async t=>{
  const f={...generate(661,9).finds[0],x:0,z:-30}
  const p={x:0,z:0},world={month:9,trees:[],rocks:[],finds:[f]}
  const fruit=orchard(new T.Scene(),world,random(12),{},true)
  const duff=forestDuff(new T.Scene(),world,{},null,true)
  const stream=geometryStream(fruit,duff,p,spawn)
  const [item]=fruit.items
  t.after(()=>{stream.dispose();fruit.dispose();duff.dispose()})
  await stream.ready
  assert.equal(item.model,null)
  const route=[f]
  for(let i=0;i<500&&!item.model;i++){
    stream.move(p,route)
    await new Promise(resolve=>setTimeout(resolve,5))
  }
  const model=item.model
  assert.ok(model)
  for(const d of [22,19.01,18.99,15,6,18,19.01,22,18,3]){
    p.z=f.z+d
    stream.move(p);fruit.move(p)
    assert.equal(item.model,model)
    assert.equal(item.root.visible,d<=19)
  }
  let released=0
  for(const g of [model.children[0].geometry,item.foot])g.addEventListener('dispose',()=>released++)
  stream.move({x:1,z:0})
  assert.equal(released,2)
})
