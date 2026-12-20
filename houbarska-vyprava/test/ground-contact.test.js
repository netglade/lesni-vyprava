import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.min.js'
import {terrainSurface,generate,random} from '../dist/ecology.js'
import {contactMap,contactTrace,contactPatch} from '../dist/ground-contact.js'
import {forestDuff} from '../dist/duff.js'
import {orchard} from '../dist/fruit.js'
import {sunProfile} from '../dist/fruit-shadow.js'

test('Průnik se svahem drží členitý okraj i po posunu lokální mapy',()=>{
  const geometry=new T.BoxGeometry(.8,.6,.36)
  const mat=new T.Matrix4().makeRotationY(.43).setPosition(5,1.3,-4)
  const ground=(x,z)=>1.3+.33*(x-5)-.14*(z+4)
  const edge=contactTrace({geometry,mat},ground)
  assert.ok(edge.length>350)
  const inverse=mat.clone().invert()
  for(let i=0;i<edge.length;i+=2){
    const x=edge[i],z=edge[i+1]
    const p=new T.Vector3(x,ground(x,z)+.005,z).applyMatrix4(inverse)
    assert.ok(Math.min(Math.abs(Math.abs(p.x)-.4),Math.abs(Math.abs(p.z)-.18))<1e-5)
  }
  const map=contactMap(),tiles=[{patches:[contactPatch({edge,key:'block'})]}]
  const {seams,seamCentre}=map.uniforms
  function read(x,z){
    const {width,data}=seams.value.image
    const ix=Math.floor((x-seamCentre.value.x+4)*width/8),iz=Math.floor((z-seamCentre.value.y+4)*width/8)
    return data[ix+iz*width]
  }
  map.move({x:5,z:-4},tiles)
  const strength=read(edge[0],edge[1])
  assert.ok(strength>200)
  assert.equal(read(5,-4),0)
  map.move({x:6,z:-5},tiles)
  assert.equal(read(edge[0],edge[1]),strength)
  map.move({x:12,z:12},tiles)
  assert.ok(seams.value.image.data.every(v=>v===0))
  map.dispose()
  mat.elements[13]+=2
  assert.equal(contactTrace({geometry,mat},ground).length,0)
})

test('Kámen má užší kontaktní stín než pařez, přímo u hrany zůstává ukotvený',()=>{
  const map=contactMap(),{data,width}=map.uniforms.seams.value.image
  const edge=new Float32Array([.5/96,.5/96])
  map.move({x:0,z:0},[{patches:[contactPatch({edge,key:'block'}),contactPatch({edge:new Float32Array([edge[0]+1,edge[1]]),key:'stump'})]}])
  const centre=(width+1)*width/2
  assert.ok(data[centre]>200)
  assert.ok(data[centre+5]>0)
  assert.equal(data[centre+6],0)
  assert.ok(data[centre+96+6]>0)
  map.dispose()
})

test('Dodatečný stín na okraji mapy se objeví i ve stoje a při posunu zachová každý pixel',()=>{
  const map=contactMap(),{data,width}=map.uniforms.seams.value.image
  const p={x:-3,z:2},edge=new Float32Array([-7.01,1.94,-6.98,2.01,-6.99,2.05])
  const patches=[contactPatch({edge,key:'block'})],tiles=[{patches}]
  map.move(p,[])
  map.changed(patches)
  map.move(p,tiles)
  const initial=data.slice()
  assert.ok(initial.some(v=>v>200))
  map.move({x:-4,z:2},tiles)
  for(let y=0;y<width;y++)for(let x=0;x<8;x++){
    const i=y*width+x
    assert.equal(data[i+96],initial[i])
  }
  map.changed(patches)
  map.move({x:-4,z:2},[])
  assert.ok(data.every(v=>!v))
  map.dispose()
})

test('Zachycený opad dorůstá na stejném místě a nezůstává po odchodu v paměti',()=>{
  const ground=terrainSurface(),x=9.49,z=26.68
  const scene=new T.Scene(),trees=[{type:'smrk',x:x+1,z,r:.39,h:17}]
  const duff=forestDuff(scene,{trees,rocks:[],finds:[],seed:5347,month:9},{})
  const geometry=new T.BoxGeometry(.63,.53,.42)
  const mat=new T.Matrix4().makeTranslation(x,ground(x,z),z)
  duff.addObstacle({x,z,key:'block',geometry,mat})
  const capture=()=>{
    duff.move({x,z})
    return scene.children.map(m=>m.geometry.attributes.position.array.slice())
  }
  const before=capture()
  assert.ok(before.length>0&&before.every(a=>a.every(Number.isFinite)))
  assert.ok(duff.contact.seams.value.image.data.some(v=>v>200))
  duff.move({x:-40,z:-35})
  assert.equal(scene.children.length,0)
  assert.deepEqual(capture(),before)
  duff.dispose()
})

test('Sluneční profil sleduje natočení klobouku a po řezu zůstává pouze stín u třeně',()=>{
  const f=generate(5347,9).finds[97]
  const stand=orchard(new T.Scene(),{finds:[f]},random(41))
  stand.move(f)
  const {fruitShape,fruitProfiles,roots}=stand.contacts
  const g=stand.items[0].model.children[0].geometry
  const profile=sunProfile(g,stand.items[0].angle)
  assert.ok(profile.height>0&&profile.bounds.every(Number.isFinite))
  assert.notDeepEqual(profile.bounds,sunProfile(g,stand.items[0].angle+.5).bounds)
  assert.deepEqual(fruitProfiles.value.image.data.slice(0,profile.bounds.length),profile.bounds)
  assert.ok(fruitShape.value[0].w>0)
  const version=fruitProfiles.value.version
  stand.move({x:f.x+.02,z:f.z})
  assert.equal(fruitProfiles.value.version,version)
  f.taken=true
  stand.move(f)
  assert.equal(fruitShape.value[0].w,0)
  assert.equal(roots.value[0].z,.32*f.scale)
  stand.dispose()
})
