import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {generate,clearing,moisture,pathDist,distance,start} from '../dist/ecology.js'
import {antPath} from '../dist/insect-habitats.js'
import {mountLandscape,readModels} from '../dist/details.js'
import {thicket} from '../dist/thicket.js'
import {planForest} from '../dist/forest.js'
import {Matrix4,Scene} from '../dist/vendor/three.module.min.js'
import {sunlight} from '../dist/sunlight.js'
import {regrowth,windfalls} from '../dist/regrowth.js'
import {footprints} from '../dist/groundcover.js'

const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))

function prepare(base){
  const scene=new Scene(),shade={shadow(){}}
  const {world,layout,sites,seeds,plan}=planForest(base,models)
  const maps={'grass-a':{},'sorrel-a':{},'fern-a':{}}
  const detail=mountLandscape(scene,world,shade,{},{models,maps},layout)
  return {scene,detail,sites,seeds,shade,plan}
}

test('Porosty nechávají místo cestám, nálezům, padlým kmenům i mravencům',()=>{
  for(const [seed,month,stands] of [[661,9,2],[529,11,1],[142,6,2]]){
    const world=generate(seed,month,stands)
    const {detail,sites,plan}=prepare(world)
    const gap=windfalls(detail.hosts,seed),fruit=footprints(),wood=footprints()
    for(const f of world.finds){
      const scale=f.placementScale??f.scale
      wood.add(f.x,f.z,.32+.14*scale)
      fruit.add(f.x,f.z,distance(f,start)<3?.32+.14*scale:.015+.03*scale)
    }
    for(const nest of sites)if(nest.kind==='nest')for(let i=0;i<=48;i++){
      const p=antPath(nest,i/48)
      fruit.add(p.x,p.z,.12)
    }
    const sizes={conifers:.33,saplings:.38,ferns:.39,bilberries:.22}
    for(const [kind,rows] of Object.entries(plan)){
      assert.ok(rows.length>400)
      for(const {x,z,s} of rows){
        const r=s*sizes[kind]
        assert.ok(clearing(x,z)>8.7&&pathDist(x,z)>.69)
        assert.ok(!fruit.near(x,z,r)&&!gap.near(x,z,r))
        if(kind==='saplings'||kind==='conifers')assert.ok(!wood.near(x,z,r))
        if(kind==='ferns')assert.ok(moisture(x,z)>=.30)
      }
    }
    const low=footprints(),tall=footprints()
    for(const p of plan.bilberries)low.add(p.x,p.z,.8)
    for(const p of plan.conifers)if(p.s>1.8)tall.add(p.x,p.z,2.4)
    assert.ok(plan.ferns.filter(p=>low.near(p.x,p.z,0)).length>250)
    assert.ok(plan.conifers.filter(p=>p.s<1&&tall.near(p.x,p.z,0)).length>50)
    world.finds[0].taken=true
    assert.deepEqual(regrowth(world,detail.hosts,sites),plan)
    detail.dispose()
  }
})

test('Borůvčí se zahustí uvnitř ostrůvků a výběžky nezakládají další generaci',()=>{
  const {plan,detail}=prepare(generate(661,9,2))
  // This expedition has 9,357 bushes before adding the short runners.
  const bushes=plan.bilberries,original=9357
  assert.ok(bushes.length>1.9*original&&bushes.length<=2*original)
  const patches=footprints(),stems=footprints()
  for(const [i,{x,z,s}] of bushes.entries()){
    if(i<original)patches.add(x,z,.32*s)
    else assert.ok(patches.near(x,z,0))
    assert.ok(!stems.near(x,z,.066*s))
    stems.add(x,z,.066*s)
  }
  detail.dispose()
})

test('Podrost vrhá jediný stín na zem i mimo dohled hráče a nezatěžuje mapu korun',()=>{
  const world=generate(5347,9),{scene,detail,plan,shade,seeds}=prepare(world)
  detail.plantFerns(plan.ferns)
  const shrubs=thicket(scene,world,shade,{},seeds,plan)
  detail.move(start,true)
  const original=scene.children.map(o=>[o,o.material,o.visible])
  const passes=[]
  const renderer={
    capabilities:{maxTextureSize:2048},setRenderTarget(){},clear(){},
    render(){
      const counts={}
      for(const [mesh,mat] of original){
        if(!mesh.visible||!mesh.count)continue
        const flags=mat.defines
        const kind=['SAPLING','BILBERRY','GRASS','SORREL','FERN'].find(k=>flags[k])
        if(!kind)continue
        if(flags.PLANT){
          assert.equal(mesh.material.defines.NEEDLE,1)
          assert.equal(mesh.material.uniforms.opacityMap.value,mat.uniforms.alphaTex.value)
        }else{
          assert.equal(flags.LOW_DETAIL,1)
          assert.equal(mesh.material.defines.SOLID,1)
          assert.ok(mesh.instanceMatrix.array[12]||mesh.instanceMatrix.array[14])
        }
        counts[kind]=(counts[kind]||0)+mesh.count
      }
      passes.push(counts)
    }
  }
  const maps=sunlight(renderer,scene,{sunMatrix:{value:new Matrix4()},crownMatrix:{value:new Matrix4()},
    sunDepth:{},sunPixel:{},crownDepth:{},crownCover:{}})
  assert.equal(passes[0].SAPLING,plan.saplings.length)
  assert.equal(passes[0].BILBERRY,plan.bilberries.length)
  assert.ok(passes[0].GRASS>0&&passes[0].SORREL>0)
  assert.deepEqual(passes[1],{FERN:plan.ferns.length})
  for(const [mesh,mat,visible] of original){
    assert.equal(mesh.material,mat)
    assert.equal(mesh.visible,visible)
  }
  maps.dispose();detail.dispose();shrubs.dispose()
})

test('Kapradiny, borůvčí a stromky používají polohy z jednoho plánu bez zásahu do výpravy',()=>{
  const world=generate(661,9,2),before=structuredClone(world)
  const {scene,detail,plan,shade,seeds}=prepare(world)
  detail.plantFerns(plan.ferns)
  const shrubs=thicket(scene,world,shade,{},seeds,plan)
  const eye={x:0,z:25,yaw:0}
  detail.move(eye,true);shrubs.move(eye,true)
  const key=(x,z)=>Math.fround(x)+','+Math.fround(z)
  for(const [kind,rows] of [['FERN',plan.ferns],['SAPLING',plan.saplings],['BILBERRY',plan.bilberries]]){
    const missing=new Set(rows.map(({x,z})=>key(x,z)))
    for(const mesh of scene.children){
      const flags=mesh.material.defines
      if(!flags[kind]||flags.LOW_DETAIL)continue
      assert.ok(mesh.count<=mesh.instanceMatrix.count)
      const m=mesh.instanceMatrix.array
      for(let j=0;j<mesh.count;j++)assert.ok(missing.delete(key(m[16*j+12],m[16*j+14])))
    }
    assert.equal(missing.size,0,kind)
  }
  assert.deepEqual(world,before)
  detail.dispose();shrubs.dispose()
})
