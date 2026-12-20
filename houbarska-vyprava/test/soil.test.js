import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,DirectionalLight,MeshBasicMaterial} from '../dist/vendor/three.module.min.js'
import {generate,terrainSurface,trail} from '../dist/ecology.js'
import {terrainTile} from '../dist/forest.js'
import {soilSites,nearSoil} from '../dist/soil.js'
import {resolution as n,span,fadeRadius} from '../dist/soil-sampling.js'
import {closeShadows} from '../dist/harvest.js'

function setup(){
  const world=generate(661,9),sites=soilSites(world),scene=new Scene(),uniforms={}
  const soil=nearSoil(scene,world,sites,uniforms)
  const tile=terrainTile(scene,new MeshBasicMaterial(),world.trees,-40,20)
  soil.register(-40,20,tile)
  const f=world.finds[372]
  sites.roots(f.x+.62,f.z,.4,9731)
  return {f,soil,scene,tile,texture:uniforms.soilMap.value,field:uniforms.mossGrid.value}
}

test('Jemná síť zachová oba trojúhelníky podloží, společné hrany i původní terén po odchodu',()=>{
  const {f,soil,scene,tile,texture}=setup(),base=terrainSurface()
  const original=tile.geometry.index.array.slice()
  soil.move(f)
  const tiles=()=>scene.children.filter(m=>m.visible&&m!==tile&&m.material===tile.material)
  const count=tiles().length
  assert.ok(count>span*span*.65&&count<span*span)
  const snapshot=texture.image.data.slice()
  for(const mesh of tiles()){
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(0)+(i%(n+1))/n,z=p.getZ(0)+Math.floor(i/(n+1))/n
      assert.ok(Math.abs(p.getX(i)-x)<.000005)
      assert.ok(Math.abs(p.getZ(i)-z)<.000005)
      assert.ok(Math.abs(p.getY(i)-base(x,z))<.000005)
    }
  }
  soil.move({x:f.x+.85,z:f.z-.6})
  soil.move({x:0,z:0})
  assert.deepEqual(tile.geometry.index.array,original)
  soil.move(f)
  assert.equal(tiles().length,count)
  // Slots outside the active disk may still contain a previous tile.
  for(let i=0;i<snapshot.length;i+=4)if(snapshot[i]){
    for(let k=i;k<i+4;k++)assert.equal(texture.image.data[k],snapshot[k])
  }
  soil.dispose()
})

test('Drobný krok zachová mech a znovu nenahrává nezměněný povrch',()=>{
  const {f,soil,scene,texture}=setup()
  soil.move(f)
  const tip=scene.children.find(m=>m.visible&&m.geometry.attributes.root)
  assert.ok(tip?.frustumCulled)
  const roots=tip.geometry.attributes.root,version=roots.version,upload=texture.version
  soil.move(f)
  assert.equal(texture.version,upload)
  soil.move({x:f.x+.02,z:f.z-.02})
  assert.equal(roots.version,version)
  assert.ok(span/2-.01>fadeRadius+Math.SQRT1_2+3/n)
  // Walk across several metre boundaries. The work of one step must
  // remain smaller than replacing an entire row of terrain or moss.
  const uploads=()=>scene.children.reduce((sum,m)=>{
    const {root,position}=m.geometry.attributes
    return sum+(root||position).version
  },0)
  for(let i=1;i<=80;i++){
    const before=uploads()
    soil.move({x:f.x+.02+i*.03,z:f.z-.02-i*.04})
    assert.ok(uploads()-before<span)
  }
  soil.dispose()
})

test('Jemný povrch přebírá vyšlapané stopy a uprostřed pěšiny nemění výšku',()=>{
  const world=generate(661,9),scene=new Scene(),mat=new MeshBasicMaterial()
  const soil=nearSoil(scene,world,soilSites(world),{}),base=terrainSurface()
  const tile=terrainTile(scene,mat,world.trees,0,20)
  soil.register(0,20,tile)
  const z=22,x=trail(z)
  soil.move({x,z})
  const src=tile.geometry.attributes.wear
  let mud=0
  for(const mesh of scene.children)if(mesh!==tile&&mesh.material===mat){
    const {wear,grove,position}=mesh.geometry.attributes
    for(let j=0;j<=n;j+=n/6)for(let i=0;i<=n;i+=n/6){
      const k=j*(n+1)+i
      const index=Math.round(position.getX(k)*6)+121*Math.round((position.getZ(k)-20)*6)
      assert.ok(Math.abs(wear.getX(k)-src.getX(index))<1e-6)
      assert.ok(Math.abs(wear.getY(k)-src.getY(index))<1e-6)
      for(let channel=0;channel<4;channel++){
        const habitat=tile.geometry.attributes.grove.getComponent(index,channel)
        assert.ok(Math.abs(grove.getComponent(k,channel)-habitat)<1e-6)
      }
      mud=Math.max(mud,wear.getY(k))
    }
  }
  assert.ok(mud>0)
  for(let i=-20;i<=20;i++){
    const v=z+i/n,u=trail(v)
    assert.equal(soil.height(u,v),base(u,v))
  }
  soil.dispose()
})

test('Polštáře a prohlubně mají centimetry a okolí řezu zůstává na původní výšce',()=>{
  const {f,soil}=setup(),base=terrainSurface()
  soil.move(f)
  let high=0,low=0
  for(let i=-80;i<=80;i++)for(let j=-80;j<=80;j++){
    const x=f.x+i/n,z=f.z+j/n,h=soil.height(x,z)-base(x,z)
    if(Math.hypot(i,j)/n<.17)assert.ok(Math.abs(h)<1e-6)
    high=Math.max(high,h);low=Math.min(low,h)
  }
  assert.ok(high>.036&&high<=.078)
  assert.ok(low<-.009&&low>=-.038)
  assert.equal(soil.height(f.x,f.z),base(f.x,f.z))
  soil.dispose()
})

test('Výška mechových polštářů zůstává při příchodu i odchodu stejná až na jemné záhyby',()=>{
  const {f,soil,field}=setup(),base=terrainSurface()
  soil.move(f)
  const version=field.version,peaks=[]
  for(let i=-62;i<=62;i++)for(let j=-62;j<=62;j++){
    if(Math.hypot(i,j)>=62)continue
    const x=f.x+i/n,z=f.z+j/n,h=soil.height(x,z)
    if(h-base(x,z)>.045)peaks.push({x,z,h})
  }
  assert.ok(peaks.length>30)
  for(const distance of [6,3,2.7,2.4,2.1,1.8,0,6]){
    soil.move({x:f.x+distance,z:f.z})
    for(const {x,z,h} of peaks)assert.ok(Math.abs(soil.height(x,z)-h)<.005)
    assert.equal(field.version,version)
  }
  soil.dispose()
})

test('Kontaktní stín rukou sleduje skutečné trojúhelníky i na hraně mechu',()=>{
  const {f,soil,scene}=setup()
  soil.move(f)
  const shadows=closeShadows(scene,new DirectionalLight(),{shadowMap:{}},soil.height)
  shadows.on(f)
  const {index,attributes:{position:p}}=scene.children.find(m=>m.material?.isShadowMaterial).geometry
  for(let i=0;i<index.count;i+=3){
    const center=get=>(get(index.getX(i))+get(index.getX(i+1))+get(index.getX(i+2)))/3
    const x=center(j=>p.getX(j)),y=center(j=>p.getY(j)),z=center(j=>p.getZ(j))
    assert.ok(Math.abs(y-soil.height(x,z))<.000006)
  }
  shadows.dispose();soil.dispose()
})
