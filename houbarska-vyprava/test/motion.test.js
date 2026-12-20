import test from 'node:test'
import assert from 'node:assert/strict'
import {adaptiveResolution,forestViewport} from '../dist/resolution.js'
import {motionFilter} from '../dist/motion-filter.js'
import {shoots} from '../dist/thicket.js'
import {plantView,sprigVisibility} from '../dist/plant-visibility.js'
import {Sprigs} from '../dist/conifers.js'
import {shader} from '../dist/light.js'
import {PerspectiveCamera,Scene,Vector2,Vector3} from '../dist/vendor/three.module.min.js'

function run(control,fps,seconds){
  const steps=[]
  for(let i=0;i<fps*seconds;i++){
    const value=control.frame(1/fps)
    if(value!==steps.at(-1))steps.push(value)
  }
  return steps
}

test('Změny kvality škálují scénu bez změny plátna, zorného úhlu a přiblížení',()=>{
  const calls=[],renderer={setDrawingBufferSize(...args){calls.push(args)}}
  const eye=new PerspectiveCamera(),resize=forestViewport(renderer,eye)
  const frame=q=>resize(1920,848,2,q)
  assert.deepEqual(frame(1),{x:2306,y:1018})
  assert.equal(eye.aspect,1920/848)
  assert.equal(eye.fov,67)
  eye.fov=36;eye.updateProjectionMatrix()
  const projection=eye.projectionMatrix.clone()
  for(const [q,x,y] of [[.91,2099,927],[.83,1914,845],[.76,1753,774],[.69,1591,702],[1,2306,1018]]){
    assert.deepEqual(frame(q),{x,y})
    assert.ok(eye.projectionMatrix.equals(projection))
  }
  assert.deepEqual(calls,[[1920,848,Math.sqrt(2350000/(1920*848))]])
})

test('Změna velikosti okna nebo hustoty displeje upraví plátno právě jednou',()=>{
  const calls=[],renderer={setDrawingBufferSize(...args){calls.push(args)}}
  const eye=new PerspectiveCamera(),resize=forestViewport(renderer,eye)
  assert.deepEqual(resize(393,852,3),{x:668,y:1448})
  assert.equal(eye.fov,74)
  resize(393,852,2,.83)
  assert.deepEqual(resize(393,852,1,.69),{x:271,y:587})
  assert.deepEqual(resize(852,393,1),{x:852,y:393})
  assert.equal(eye.fov,67)
  assert.equal(eye.aspect,852/393)
  assert.deepEqual(calls,[[393,852,1.7],[393,852,1],[852,393,1]])
  assert.deepEqual(resize(1,1,1,.69),{x:1,y:1})
})

test('Po delším zpomalení se rozlišení vrací po stupních, i při limitu 30 snímků',()=>{
  const control=adaptiveResolution()
  assert.deepEqual(run(control,18,14),[1,.91,.83,.76,.69])
  assert.deepEqual(run(control,60,36),[.69,.76,.83,.91,1])
  assert.deepEqual(run(control,22,4),[1,.91])
  assert.deepEqual(run(control,30,18),[.91,1])
})

test('Krátké zadrhnutí, pauza a kolísání kolem prahu nevyvolají přeskakování kvality',()=>{
  const control=adaptiveResolution()
  run(control,60,2)
  control.frame(.23)
  assert.deepEqual(run(control,60,4),[1])
  run(control,22,1.5)
  assert.equal(control.frame(5),1)
  assert.deepEqual(run(control,22,1.5),[1])
  run(control,50,5)
  for(let i=0;i<6;i++)assert.deepEqual(run(control,i%2?28:27,2),[1])
  run(control,18,3)
  assert.deepEqual(run(control,60,4),[.91])
  control.reset()
  assert.equal(control.frame(1/60),1)
})

test('Předchozí obraz sleduje kameru a po střihu, změně rozlišení nebo focení se zahodí',()=>{
  const uniforms={},history=motionFilter(uniforms)
  const eye=new PerspectiveCamera(67,16/9,.028,96),size=new Vector2(1024,576)
  const next=(dt=1/60)=>{
    eye.updateMatrixWorld()
    history.next(eye,size,dt,0)
    return uniforms.persistence.value
  }
  assert.equal(next(),0)
  const point=new Vector3(1,.7,-6),original=point.clone().project(eye)
  eye.position.set(.1,.04,.05)
  eye.rotation.set(-.05,.11,0,'YXZ')
  assert.ok(next()>.5)
  const previous=point.applyMatrix4(eye.matrixWorldInverse).applyMatrix4(uniforms.toPrevious.value)
  assert.ok(previous.distanceTo(original)<1e-8)
  size.set(800,450)
  assert.equal(next(),0)
  assert.ok(next()>.5)
  eye.position.x+=10
  assert.equal(next(),0)
  eye.rotation.y+=1
  assert.equal(next(),0)
  assert.equal(next(-1),0)
  assert.equal(next(.5),0)
  history.reset(true)
  assert.equal(next(),0)
  history.dispose()
})

test('Výhony borůvčí sdílejí rozvětvení a každý list se odhrnuje spolu se svou větvičkou',()=>{
  for(const month of [6,9,11]){
    const bush=shoots('bilberry',46,false,month)
    const {position,shootTip,shootBase,uv}=bush.attributes
    assert.equal(shootBase.count,position.count)
    const joint=new Vector3().fromBufferAttribute(shootTip,0)
    assert.equal(shootTip.count,position.count)
    const probes=new Set(),ends=new Set()
    const key=i=>new Vector3().fromBufferAttribute(shootTip,i).toArray().join(',')
    for(let i=0;i<position.count;i++){
      assert.ok(joint.equals(new Vector3().fromBufferAttribute(shootBase,i)))
      probes.add(key(i))
      if(uv.getX(i)>=0)continue
      const tip=new Vector3().fromBufferAttribute(shootTip,i)
      if(tip.distanceTo(new Vector3().fromBufferAttribute(position,i))<.003)ends.add(key(i))
    }
    assert.equal(probes.size,6) // one shared base and five shoots
    assert.deepEqual(probes,ends)
    const faces=bush.index.array
    for(let i=0;i<faces.length;i+=3){
      assert.equal(key(faces[i]),key(faces[i+1]))
      assert.equal(key(faces[i]),key(faces[i+2]))
    }
    bush.dispose()
  }
})

test('Přechod stébla zachová krajní body a vynechaný pár vrcholů leží na vzdáleném modelu',()=>{
  const near=shoots('grass',46),far=shoots('grass',46,true)
  const p=near.attributes.position.array,d=near.attributes.collapse.array,q=far.attributes.position.array
  for(let i=0;i<p.length/21;i++)for(let j=0;j<21;j++){
    const k=21*i+j,m=15*i+j
    const expected=j<6?q[m]:j<12?(q[m-6]+q[m])*.5:q[m-6]
    assert.ok(Math.abs(p[k]+d[k]-expected)<1e-6)
  }
  near.dispose();far.dispose()
})

test('Výběr rostlin pokryje i okraje obrazu po malém kroku a otočení kamery',()=>{
  const select=plantView(),eye=new PerspectiveCamera(67,16/9,.028,96)
  eye.updateMatrixWorld()
  const initial=select(eye)
  assert.ok(initial(0,0,-12,.2))
  assert.ok(!initial(0,0,12,.2))
  assert.ok(!initial(-40,0,-12,.2))
  for(const sign of [-1,1]){
    eye.position.x=.29*sign
    eye.rotation.y=.089*sign
    eye.updateMatrixWorld()
    assert.equal(select(eye),initial)
    for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,.98,.9999]){
      const p=new Vector3(x,y,z).unproject(eye)
      assert.ok(initial(p.x,p.y,p.z,0))
    }
  }
  eye.position.x=.32
  eye.updateMatrixWorld()
  const moved=select(eye)
  assert.notEqual(moved,initial)
  eye.rotation.y=Math.PI
  eye.updateMatrixWorld()
  const reversed=select(eye)
  assert.notEqual(reversed,moved)
  assert.ok(reversed(0,0,12,.2))
  eye.fov=35
  eye.updateProjectionMatrix()
  assert.notEqual(select(eye),reversed)
})

test('Vzdálené jehličí přechází po větvičkách v obou směrech bez nového přenosu dat',()=>{
  const batch=new Sprigs(false),meshes=[]
  batch.add('lower',new Vector3(1,2,-3),.2,.7,.1,.4,-.02,.16,[.6,.7,.8])
  batch.flush(undefined,new Scene(),meshes)
  const g=meshes[0].geometry,select=sprigVisibility(g),visible=()=>true
  const {near,middle,far,offset}=g.userData.sprigDetail
  const buffer=g.attributes.sprigRoot.data,version=buffer.version
  const detail=(distance,start,count)=>{
    select(visible,distance+offset)
    assert.deepEqual(g.drawRange,{start,count})
  }
  detail(11,0,near)
  detail(13,near,middle)
  detail(11,near,middle)
  detail(27,near+middle,far)
  detail(26,near+middle,far)
  detail(25.5,near,middle+far)
  assert.equal(g.userData.sprigDetail.blend,.75)
  detail(25,near,middle+far)
  assert.equal(g.userData.sprigDetail.blend,.5)
  detail(24,near,middle)
  detail(23,near,middle)
  detail(25,near,middle+far)
  assert.equal(g.userData.sprigDetail.blend,.5)
  detail(9,0,near)
  detail(60,near+middle,far)
  select(null,60)
  assert.equal(g.userData.sprigDetail.blend,0)
  assert.deepEqual(g.drawRange,{start:0,count:near})
  assert.equal(buffer.version,version)
  assert.equal(g.instanceCount,1)
  g.dispose();meshes[0].material.dispose()
})

test('Sdílený materiál nepřenáší přechod na další porost ani na uložený pohled',()=>{
  const batch=new Sprigs(true),meshes=[],mat=shader('TIPS',{})
  batch.add('outer',new Vector3(1,2,-3),.2,.7,.1,.4,-.02,.16,[.6,.7,.8])
  batch.flush(mat,new Scene(),meshes)
  const mesh=meshes[0],g=mesh.geometry,select=sprigVisibility(g)
  const {near,middle,offset}=g.userData.sprigDetail
  const {standFade,sprigBlend}=mat.uniforms
  const before=object=>mat.onBeforeRender(null,null,null,g,object)
  mesh.userData.standView={fade:.5}
  select(()=>true,25+offset)
  before(mesh)
  assert.equal(standFade.value,.5)
  assert.equal(sprigBlend.value.x,.5)
  const split=sprigBlend.value.y
  assert.ok(g.index.array.subarray(near,near+middle).every(id=>id<split))
  assert.ok(g.index.array.subarray(near+middle).every(id=>id>=split))
  mat.uniformsNeedUpdate=false
  select(()=>true,40)
  before({userData:{}})
  assert.equal(standFade.value,0)
  assert.equal(sprigBlend.value.x,0)
  assert.ok(mat.uniformsNeedUpdate)
  g.dispose();mat.dispose()
})

test('Výběr jehličí zachová pořadí, barvy a vítr a pro focení vrátí všechny větvičky',()=>{
  const batch=new Sprigs(false),meshes=[]
  for(const [i,x] of [-10,10,-10,10].entries()){
    batch.add('lower',new Vector3(x,1+i,-2),.2,.7,.1,.4,-.02,.16,[.6,.7,.8],.05,.37+i)
  }
  batch.flush(undefined,new Scene(),meshes)
  const g=meshes[0].geometry,b=g.attributes.sprigRoot.data,full=b.array.slice()
  const select=sprigVisibility(g),right=x=>x>0
  select(right)
  assert.equal(g.instanceCount,2)
  assert.deepEqual(b.array.slice(0,16),full.slice(16,32))
  assert.deepEqual(b.array.slice(16,32),full.slice(48,64))
  const version=b.version
  select(right)
  select(x=>x>1)
  assert.equal(b.version,version)
  for(let i=0;i<2;i++){
    select(()=>false)
    assert.equal(g.instanceCount,0)
    select(null)
    assert.equal(g.instanceCount,4)
    assert.deepEqual(b.array,full)
  }
  g.dispose();meshes[0].material.dispose()
})
