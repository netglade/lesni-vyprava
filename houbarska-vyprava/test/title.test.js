import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {livingTitle} from '../dist/title.js'
import {leafAtlas,forestLeaves} from '../dist/leaf-atlas.js'
import {FileLoader} from '../dist/vendor/three.module.min.js'
import {random} from '../dist/ecology.js'
import {scenes,nextScene,titleAsset} from '../dist/title-scenes.js'

test('Úvod vystřídá všechny čtyři pohledy a neopakuje záběr ani mezi sériemi',()=>{
  const ids=new Set(scenes.map(s=>s.id))
  assert.equal(ids.size,4)
  for(const rand of [random(5347),()=>0,()=>.99999]){
    let state=null
    for(let i=0;i<30;i++){
      const seen=new Set()
      for(let j=0;j<ids.size;j++){
        const next=nextScene(JSON.parse(JSON.stringify(state)),rand)
        assert.notEqual(next.last,state?.last)
        seen.add(next.last)
        assert.equal(next.remaining.length,ids.size-j-1)
        state=next
      }
      assert.deepEqual(seen,ids)
    }
  }
})

test('Neznámé nebo duplicitní záběry z úložiště se vynechají',()=>{
  const state={last:'pesina',remaining:['stary','pesina','hrib','hrib']}
  assert.deepEqual(nextScene(state),{last:'hrib',remaining:[]})
  assert.notEqual(nextScene({last:'pesina',remaining:42},()=>0).last,'pesina')
})

test('Každý pohled má vlastní snímky, hloubku a větve se správnou kamerou',()=>{
  const names=new Set()
  for(const {id,pose:[x,z,,yaw,pitch]} of scenes){
    function asset(part){
      const name=titleAsset(id,part)
      assert(!names.has(name),name)
      names.add(name)
      return new URL('../dist/art/'+name,import.meta.url)
    }
    for(const part of ['poster','pruchod.jpg','hloubka.webp'])assert(statSync(asset(part)).size>0)
    const data=readFileSync(asset('koruny.bin'))
    const packed=readFileSync(asset('koruny.bin.gz'))
    assert(packed.length<data.length*.6)
    assert.deepEqual(gunzipSync(packed),data)
    const n=data.readUInt32LE(0)
    const meta=JSON.parse(data.toString('utf8',4,4+n))
    assert.deepEqual([meta.eye[0],meta.eye[2],meta.yaw,meta.pitch],[x,z,yaw,pitch])
    // The title requests this atlas in parallel with the geometry.
    assert.equal(meta.atlas,4)
    assert(meta.layout.length>0&&meta.layout.every(m=>m.name==='crown'))
    let size=(n+7)&~3
    for(const {vertices,indices} of meta.layout){
      assert(vertices>0&&indices>0&&indices%3===0)
      size+=vertices*32+indices*(vertices>65535?4:2)
    }
    assert.equal(data.length,size)
  }
})

function menu(t){
  const reduced={matches:false}
  const poster={style:{setProperty(){}},getAttribute(){return this.src}}
  const classes=new Set()
  const layer={
    parentElement:{querySelector:()=>poster},
    dataset:{},append(){},
    classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c)}
  }
  globalThis.matchMedia=()=>reduced
  globalThis.document={createElement:()=>Object.assign(new EventTarget(),{remove(){}})}
  t.after(()=>{delete globalThis.matchMedia;delete globalThis.document})
  const requests=[],frames=[],events=[]
  const renderer={
    resize(){},dispose(){events.push('dispose')},
    async sharpen(id){events.push('sharpen '+id)},
    load(id,opening=false){
      return new Promise(resolve=>requests.push({id,opening,finish:()=>resolve({
        draw(age,weight){frames.push({id,age,weight})}
      })}))
    }
  }
  const title=livingTitle(layer,()=>null,()=>{},()=>events.push('ready'),()=>renderer)
  title.enter({last:'pesina',remaining:['hrib']})
  let now=0
  function tick(count=1,visible=true,paused=false){
    for(let i=0;i<count;i++)title.frame(now+=100,visible,paused,0)
  }
  return {title,layer,requests,frames,events,tick,reduced,poster}
}

test('První pohled se hýbe samostatně a při pomalém načítání se prolnutí nezkrátí',async t=>{
  const {layer,requests,frames,events,tick,poster}=menu(t)
  assert.equal(poster.src,'./art/mobile-pesina.webp')
  tick()
  assert.equal(requests.length,1)
  assert.equal(requests[0].id,'pesina')
  assert(requests[0].opening)
  assert.deepEqual(events,[])
  requests[0].finish()
  await Promise.resolve()
  assert.equal(requests.length,1)
  tick()
  assert(layer.classList.contains('ready'))
  assert.deepEqual(events,['sharpen pesina','ready'])
  assert.deepEqual(requests.map(r=>r.id),['pesina','hrib'])
  tick(180)
  assert(frames.at(-1).age>17)
  assert(frames.every(f=>f.id==='pesina'))
  requests[1].finish()
  await Promise.resolve()
  tick(10)
  assert.equal(frames.at(-1).id,'hrib')
  assert(frames.at(-1).weight>0&&frames.at(-1).weight<.5)
  assert.equal(layer.dataset.scene,'pesina')
  const count=frames.length
  tick(50,true,true)
  assert.equal(frames.length,count)
  tick(8)
  assert.equal(layer.dataset.scene,'hrib')
  assert.equal(requests.length,2)
  tick(15)
  assert.equal(requests.length,3)
  assert.equal(frames.at(-1).weight,1)
})

test('Odchod z nabídky zahodí opožděný záběr a omezení pohybu ponechá statický snímek',async t=>{
  const {title,requests,frames,events,tick,reduced,poster}=menu(t)
  tick()
  tick(1,false)
  assert.deepEqual(events,['dispose'])
  requests[0].finish()
  await Promise.resolve()
  reduced.matches=true
  title.enter({last:'hrib',remaining:[]})
  tick(3)
  assert.equal(poster.src,'./art/hrib.jpg')
  assert.deepEqual(events,['dispose','ready'])
  assert.equal(requests.length,1)
  assert.equal(frames.length,0)
})

test('Úvod a výprava sdílejí jedno stažení listí i při souběžném načítání',async t=>{
  const request=t.mock.method(FileLoader.prototype,'loadAsync',async path=>new Blob([path]))
  const loader={loadAsync:async url=>(await fetch(url)).text()}
  const [menu,forest]=await Promise.all([leafAtlas(),forestLeaves(loader)])
  assert.equal(request.mock.callCount(),1)
  assert.equal(await menu.text(),'./art/listovi.webp')
  assert.equal(forest,await menu.text())
})
