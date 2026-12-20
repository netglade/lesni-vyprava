import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,terrainSurface,byId,inSeason,distance,moisture,pathDist,clearing,collectible,GOAL,sign,start,conditions,radius} from '../dist/ecology.js'
import {mushroom,footRadius} from '../dist/mushrooms.js'
import {obstacles,walkPath,clearLine} from '../dist/walk.js'
import {orchard} from '../dist/fruit.js'
import {picking,gripPoint,holdKnife,closeShadows,harvestContact} from '../dist/harvest.js'
import {Group,DirectionalLight,PerspectiveCamera,Box3,ShaderLib,Vector3} from '../dist/vendor/three.module.min.js'

test('Obnovená výprava zachová rozložení lesa, hmotnost i poškození jednotlivých hub',()=>{
  const a=generate(661,9)
  assert.deepEqual(a,generate(661,9))
  assert.notDeepEqual(a.finds,generate(662,9).finds)
  assert.equal(new Set(a.finds.map(f=>f.variant)).size,a.finds.length)
})

test('Všech šest měsíců, 240 lesů. Každý nález odpovídá povolenému stanovišti',()=>{
  const kinds=new Set()
  let fruit=0
  for(let i=0;i<240;i++){
    const month=6+i%6,w=generate(133*997*i+5,month)
    const allowed=Object.values(byId).filter(s=>inSeason(s,month)).map(s=>s.id)
    assert.deepEqual(new Set(w.finds.map(f=>f.id)),new Set(allowed))
    assert.ok(w.finds.filter(collectible).length>GOAL*2)
    assert.ok(w.finds.find(f=>collectible(f)&&distance(f,start)<3))
    assert.ok(w.finds.find(f=>f.id==='babka'&&f.condition==='mold'))
    for(const f of w.finds){
      const s=byId[f.id],tree=w.trees[f.tree]
      assert(s.trees.includes(f.host)&&inSeason(s,month))
      assert(Math.hypot(f.x,f.z)<=radius-1.6&&pathDist(f.x,f.z)>=1.1)
      if(s.id==='bedla'){assert.equal(f.host,'okraj');assert(clearing(f.x,f.z)<8)}
      else {assert.equal(f.host,tree.type);assert(distance(f,tree)<=3.21)}
      if(f.id==='kozak'||f.id==='kremenac')assert.equal(f.host,'briza')
      if(f.id==='klouzek')assert.equal(f.host,'borovice')
      if(f.id==='liskovka')assert(moisture(f.x,f.z)>=.51)
      if(f.condition==='mold')assert(['babka','hnedy'].includes(f.id))
      if(f.condition==='young'){
        assert(f.scale>f.placementScale&&f.scale<=.52)
        if(f.id==='liska')assert(f.scale>=.45)
      }
      if(s.kind!=='jedlá'||['young','mold'].includes(f.condition))assert(!collectible(f))
      kinds.add(f.condition);fruit++
    }
  }
  assert.deepEqual(kinds,new Set(Object.keys(conditions)))
  console.log(fruit+' ověřených plodnic')
})

test('Nejmenší mladé houby mají nad zemí výšku odpovídající druhu',()=>{
  // Measure the cap itself, excluding any needles or leaves resting on it.
  const minimumMM={liska:25,liskovka:20,klouzek:21,babka:23,hnedy:25,smrk:30,
    zluc:27,kozak:30,kremenac:35,cervena:35,zelena:32,tygrovana:29,bedla:49}
  const smallest=new Map(),ground=terrainSurface()
  for(let seed=1;seed<=24;seed++)for(const f of generate(seed,9).finds){
    if(f.condition==='young'&&f.scale<(smallest.get(f.id)?.scale??Infinity))smallest.set(f.id,f)
  }
  assert.equal(smallest.size,Object.keys(byId).length)
  for(const [id,f] of smallest){
    const stand=orchard(new Group(),{finds:[f]},()=>.5)
    stand.move(f)
    const {root,model}=stand.items[0],g=model.children[0].geometry
    let top=0
    for(let i=0;i<g.groups[0].count;i++)
      top=Math.max(top,g.attributes.position.getY(g.index.getX(i)))
    const mm=1000*(root.position.y+top*root.scale.y-ground(f.x,f.z))
    stand.dispose()
    assert.ok(mm>=minimumMM[id],id+' '+mm+' mm')
    if(id==='liska')assert.ok(mm<=30)
  }
})

test('Z libovolného porostu lze s košíkem dojít zpět k rozcestníku',()=>{
  for(let i=0;i<24;i++){
    const w=generate(i*1073+983,6+i%6), obs=obstacles(w)
    let p=start
    for(const target of [...w.finds.filter(collectible).filter((_,j)=>j%8===0).slice(0,6),sign]){
      const route=walkPath(p,target,obs,1.98)
      assert.ok(route)
      for(const q of route){
        assert.ok(clearLine(p,q,obs,.219))
        p=q
      }
      assert(distance(p,target)<=2.01)
    }
  }
})

test('Atlas a les používají shodnou geometrii i materiál pro každý druh a stav',()=>{
  for(const id of Object.keys(byId))for(const condition of Object.keys(conditions)){
    const mesh=mushroom(id,28841,condition,true),bounds=new Box3().setFromObject(mesh)
    const guide=mushroom(id,28841,condition).children[0]
    const body=mesh.children[0]
    assert.equal(body.material[0],guide.material[0]);assert.equal(body.material[1],guide.material[1])
    assert.deepEqual(body.geometry.index.array,guide.geometry.index.array)
    for(const k of ['position','normal','color','uv'])assert.deepEqual(body.geometry.attributes[k].array,guide.geometry.attributes[k].array)
    if(condition!=='young'){
      for(const az of [-1.6,0,2.4]){
        const {point,radius}=gripPoint(mesh,1,az)
        assert.ok(point.toArray().every(Number.isFinite)&&point.y>0&&point.y<bounds.max.y)
        assert.ok(radius>.001&&radius<.065,id+' / '+condition)
      }
    }
    assert(bounds.max.y>.017&&bounds.max.y<.51)
    for(const a of Object.values(mesh.children[0].geometry.attributes))assert(a.array.every(Number.isFinite))
  }
})

test('Přiblížení, fotorežim a pohyb ruky zachovají tutéž plodnici bez výměny sítě',()=>{
  const f=generate(3412,9).finds[0],scene=new Group()
  const stand=orchard(scene,{finds:[f]},()=>.11),it=stand.items[0]
  const player={x:f.x,y:1.55,z:f.z+8,yaw:0,pitch:-.27}
  stand.move(player)
  const model=it.model,mesh=model.children[0],g=mesh.geometry,skin=mesh.material
  const verify=()=>{
    assert.ok(it.model===model&&it.model.children[0]===mesh)
    assert.ok(mesh.geometry===g&&mesh.material===skin&&model.parent===it.root)
    assert.equal(it.root.children.length,it.base?2:1)
  }
  for(const d of [4,3.51,3.49,2.88,2.8,1.32,1.30,1.312,.61,.21,1.42,2.3]){
    for(const photo of [false,true]){player.z=f.z+d;player.photo=photo;stand.move(player);verify()}
  }
  const rig={root:new Group(),right:new Group(),left:new Group()},eye=new PerspectiveCamera()
  player.knife=true
  eye.aspect=16/9
  const rest=new Group()
  holdKnife(rest,eye.aspect,0)
  const animation=picking(rig,it,f,player)
  for(let i=0;i<101;i++){
    animation.update(i/100,eye);verify()
    if(i===0||i===100){
      const offset=rig.right.position.clone().applyQuaternion(rig.root.quaternion).add(rig.root.position).sub(eye.position).applyQuaternion(eye.quaternion.clone().invert())
      assert.ok(offset.distanceTo(rest.position)<1e-6)
      const rotation=eye.quaternion.clone().invert().multiply(rig.root.quaternion).multiply(rig.right.quaternion)
      assert.ok(rest.quaternion.angleTo(rotation)<1e-6)
      assert.equal(rig.right.visible,true)
    }
  }
  animation.end();verify()
  stand.dispose();assert.equal(scene.children.length,0)
})


test('Při sběru se kontakt s porostem pohybuje s oběma rukama i špičkou nože a po řezu odezní',()=>{
  const f=generate(661,9).finds[0]
  for(const [yaw,knife,aspect] of [[.72,true,.5],[-2.2,false,16/9]]){
    const stand=orchard(new Group(),{finds:[f]},()=>.11)
    const player={x:f.x-Math.sin(yaw),z:f.z+Math.cos(yaw),y:1.2,yaw,pitch:-.5,knife}
    stand.move(player)
    const rig={root:new Group(),right:new Group(),left:new Group()},eye=new PerspectiveCamera(67,aspect)
    rig.root.add(rig.left,rig.right)
    rig.leftSleeve=new Group();rig.rightSleeve=new Group()
    rig.left.add(rig.leftSleeve);rig.right.add(rig.rightSleeve)
    rig.leftSleeve.rotation.z=-.42;rig.rightSleeve.rotation.z=.27
    for(const hand of rig.root.children)hand.scale.setScalar(.001)
    const pick=picking(rig,stand.items[0],f,player),contact=harvestContact()
    const {pressLeft,pressRight,sleeveLeft,sleeveRight,bladeTip,reach}=contact.uniforms
    for(let i=0;i<=100;i++){
      const t=i/100,{amount}=pick.update(t,eye)
      rig.root.updateMatrixWorld(true)
      contact.update(rig,amount)
      assert.equal(pressLeft.value.y>-90,rig.left.visible)
      assert.equal(pressRight.value.y>-90,rig.right.visible)
      assert.equal(bladeTip.value.y>-90,rig.right.visible)
      for(const [hand,sleeve,probe,sign] of [[rig.left,rig.leftSleeve,sleeveLeft,-1],[rig.right,rig.rightSleeve,sleeveRight,1]]){
        assert.equal(probe.value.y>-90,hand.visible)
        if(hand.visible){
          const local=sleeve.worldToLocal(probe.value.clone())
          assert.ok(local.distanceTo(new Vector3(sign*201,52,162))<1e-7)
        }
      }
      if(rig.right.visible){
        const tip=rig.right.worldToLocal(bladeTip.value.clone())
        assert.ok(tip.distanceTo(new Vector3(-91,-15.3,0))<1e-7)
      }
      if(t>=.42&&t<=.62){
        assert.equal(reach.value.w,1)
        assert.ok(distance(bladeTip.value,f)<.14)
        assert.ok(distance(pressLeft.value,f)<.15&&distance(pressRight.value,f)<.16)
      }
      if(!i||i===100)assert.equal(reach.value.w,0)
    }
    pick.end();contact.clear()
    for(const tip of [pressLeft,pressRight,sleeveLeft,sleeveRight,bladeTip])assert.equal(tip.value.y,-100)
    stand.dispose()
  }
})

test('Ani načtení vzdálené plodnice nezmění její natočení, kresbu nebo tvar',()=>{
  const f=generate(9715,9).finds[1]
  const stand=orchard(new Group(),{finds:[f]},()=>.382)
  const it=stand.items[0]
  const at=d=>stand.move({x:f.x,z:f.z+d})
  at(21)
  assert.ok(it.model&&!it.root.visible)
  const original=it.model
  at(18.9)
  const far=it.root.scale.x
  at(16)
  assert.ok(far>0&&it.root.scale.x>far&&it.model===original)
  at(14)
  const size=it.root.scale.x
  for(const d of [5,2,1.34,1.3,1,.1,3,14]){at(d);assert.equal(it.root.scale.x,size);assert.equal(it.model,original)}
  at(23);assert.equal(it.model,original)
  at(29);assert.equal(it.model,null)
  at(20)
  assert.equal(it.model.rotation.y,original.rotation.y)
  for(const key of ['position','color','uv'])assert.deepEqual(it.model.children[0].geometry.attributes[key].array,original.children[0].geometry.attributes[key].array)
  stand.dispose()
})

test('Houba v lese přebírá stín stromů, atlas má vlastní světlo a řez zůstává bez hlíny',()=>{
  const f=generate(661,9).finds.find(collectible)
  const light={shade:{value:null},sunDepth:{value:null}}
  const stand=orchard(new Group(),{finds:[f]},()=>.382,light)
  stand.move(f)
  const item=stand.items[0],body=item.model.children[0]
  const atlas=mushroom(f.id,f.variant,f.condition).children[0]
  assert.notEqual(body.material[0],atlas.material[0])
  assert.notEqual(body.material[1],atlas.material[1])
  assert.equal(atlas.geometry.getAttribute('stemSoil'),undefined)
  const shaderFor=m=>{
    const shader={...ShaderLib.standard,uniforms:{}}
    m.onBeforeCompile(shader)
    return shader
  }
  const forestShader=shaderFor(body.material[0])
  assert.equal(forestShader.uniforms.shade,light.shade)
  assert.equal(forestShader.uniforms.sunDepth,light.sunDepth)
  assert.equal(shaderFor(atlas.material[0]).uniforms.shade,undefined)
  item.cut()
  assert.equal(item.base.material,body.material[1])
  for(const g of [body.geometry,item.base.geometry]){
    const [start,end]=g.userData.stipe,mask=g.getAttribute('stemSoil')
    assert.ok(mask.getX(start)>0)
    assert.ok(end<mask.count)
    assert.ok(mask.array.subarray(0,mask.itemSize*start).every(v=>v===0))
    assert.ok(mask.array.subarray(mask.itemSize*end).every(v=>v===0))
  }
  stand.dispose()
})

test('Stanoviště mění zrnka u paty stejné houby a stín zůstává u země',()=>{
  const world=generate(5347,9)
  const f=world.finds[311],dry=world.finds[304]
  const finds=[f,{...f,x:dry.x,z:dry.z}]
  const stand=orchard(new Group(),{...world,finds},()=>.382,{})
  const stems=stand.items.map(item=>{
    stand.move(item.f)
    const {roots,rootCount}=stand.contacts,contact=roots.value[0]
    assert.ok(rootCount.value>0)
    assert.deepEqual(contact.toArray(),[item.f.x,item.f.z,f.scale,footRadius(f)/f.scale])
    const g=item.model.children[0].geometry,mask=g.attributes.stemSoil
    const {dirtStart,dirtEnd}=g.userData.cut
    const grains=g.index.array.slice(dirtStart,dirtEnd)
    return {moss:mask.getW(g.userData.stipe[0]),grains,cap:g.attributes.position.array.slice(0,3*g.userData.stipe[0])}
  })
  assert.ok(stems[0].moss>460&&stems[1].moss===0)
  assert.deepEqual(stems[0].cap,stems[1].cap)
  assert.notDeepEqual(stems[0].grains,stems[1].grains)
  stand.move({x:100,z:100})
  assert.equal(stand.contacts.rootCount.value,0)
  stand.dispose()
})

test('Řez oddělí jen horní část a ponechá stejnou patu i po návratu do uložené výpravy',()=>{
  const finds=generate(661,9).finds.filter(collectible)
  const kinds=new Map(finds.map(f=>[f.id,f]))
  for(const f of kinds.values()){
    const make=()=>orchard(new Group(),{finds:[{...f}]},()=>.382,{})
    const scene=make(),item=scene.items[0],player={x:f.x+.62,y:1,z:f.z+.5,yaw:0,pitch:-.5}
    scene.move(player)
    const body=item.model.children[0],g=body.geometry,h=g.userData.cut.height
    const rig={root:new Group(),right:new Group(),left:new Group()},eye=new PerspectiveCamera()
    const pick=picking(rig,item,item.f,player)
    pick.update((.429+.612)/2,eye)
    assert.equal(item.base,null)
    // The wrist can rise uphill. Check the sharpened edge at mid-stroke
    // in the knife's own frame, not the height of the handle.
    const cut=g.userData.cut
    const contact=new Vector3(cut.x,h,cut.z).multiplyScalar(item.root.scale.x)
      .applyAxisAngle(new Vector3(0,1,0),item.angle-rig.root.rotation.y)
      .sub(rig.right.position).applyQuaternion(rig.right.quaternion.clone().invert())
    const u=-contact.x/.091
    assert.ok(u>0&&u<=1)
    assert.ok(Math.abs(contact.z)<.002,f.id)
    assert.ok(Math.abs(contact.y*1000-(-10.3+18*u*(1-u)-5*u**5))<2,f.id)
    pick.update(.63,eye)
    const base=item.base,positions=base.geometry.attributes.position
    assert.equal(base.parent,item.root)
    assert.equal(base.rotation.y,item.angle)
    assert.ok(positions.array.every(Number.isFinite))
    // Only the fresh cross-section is new. All other points (including
    // soil specks) must have been present before the knife touched the stem.
    const point=(p,i)=>[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e6)).join(',')
    const original=new Set()
    for(let i=g.userData.stipe[0];i<g.userData.stipe[1];i++)original.add(point(g.attributes.position,i))
    for(let i=g.userData.cut.dirtStart;i<g.userData.cut.dirtEnd;i++){
      original.add(point(g.attributes.position,g.index.getX(i)))
    }
    for(let i=0;i<positions.count;i++){
      if(Math.abs(positions.getY(i)-h)>1e-7)assert.ok(original.has(point(positions,i)),f.id)
    }
    // Compare the entire perimeter on the rooted side with the last
    // exposed stem ring in the hand, including any twist or bend.
    const bottom=g.index.getX(g.userData.cut.lower)
    const soil=base.geometry.attributes.stemSoil.array
    assert.deepEqual(soil.slice(0,4*base.geometry.userData.stipe[1]),g.attributes.stemSoil.array.slice(4*bottom,4*g.userData.stipe[1]),f.id)
    for(let i=0;i<79;i++)for(const key of ['getX','getY','getZ']){
      assert.ok(Math.abs(positions[key](i)-g.attributes.position[key](bottom+i))<1e-7,f.id)
    }
    for(const {start,count} of g.groups){
      for(let i=start;i<start+count;i++)assert.ok(g.attributes.position.getY(g.index.getX(i))>=h-1e-7,f.id)
    }
    pick.update(.75,eye)
    assert.ok(item.model.position.y>.02)
    assert.equal(item.base,base)
    pick.end();item.f.taken=true;scene.move(player)
    assert.equal(item.model,null)
    assert.equal(scene.contacts.roots.value[0].z,f.scale*.32)
    assert.equal(item.base,base)
    assert.ok(item.root.visible)
    scene.move({x:f.x+32,z:f.z})
    assert.equal(item.base,null)
    scene.move(player)
    assert.deepEqual(item.base.geometry.attributes.position.array,positions.array)
    scene.dispose()
    f.taken=true
    const restored=make()
    restored.move(player)
    assert.equal(restored.items[0].model,null)
    assert.deepEqual(restored.items[0].base.geometry.attributes.position.array,positions.array)
    assert.deepEqual(restored.items[0].base.geometry.attributes.stemSoil.array,soil)
    restored.dispose()
  }
})

test('Stíny při řezu leží na trojúhelnících terénu i na svahu',()=>{
  const scene=new Group(),sun=new DirectionalLight(),ground=terrainSurface()
  const shadows=closeShadows(scene,sun,{shadowMap:{}})
  const receiver=scene.children.find(m=>m.material?.isShadowMaterial)
  for(const f of [{x:-9.642,z:-.383},{x:41.28,z:7.391}]){
    shadows.on(f)
    const {index,attributes:{position:p}}=receiver.geometry
    // Check face centres too. Matching only the vertices misses flipped diagonals.
    for(let i=0;i<index.count;i+=3){
      const center=get=>(get(index.getX(i))+get(index.getX(i+1))+get(index.getX(i+2)))/3
      const x=center(j=>p.getX(j))+receiver.position.x,z=center(j=>p.getZ(j))+receiver.position.z
      const y=center(j=>p.getY(j))+receiver.position.y
      assert.ok(Math.abs(y-ground(x,z))<.000005)
    }
    shadows.off()
  }
  shadows.dispose()
})
