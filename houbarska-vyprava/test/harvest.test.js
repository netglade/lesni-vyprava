import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,PerspectiveCamera,Texture,Vector3} from '../dist/vendor/three.module.min.js'
import {generate,random,terrainSurface} from '../dist/ecology.js'
import {readModels} from '../dist/details.js'
import {planForest} from '../dist/forest.js'
import {orchard} from '../dist/fruit.js'
import {equipment,picking} from '../dist/harvest.js'

function binary(name){
  const bytes=readFileSync(new URL('../dist/art/'+name+'.bin',import.meta.url))
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
}

function hands(){
  // Fabric pixels are irrelevant here. Keep the actual meshes, including
  // the grip morphs and the articulated cuffs used by the renderer.
  const context={createImageData:()=>({data:[]}),putImageData(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  try{return equipment(new Group(),new Texture(),new Texture(),binary('hands'))}
  finally{delete globalThis.document}
}

test('Sběr na prudkém svahu drží rukavice a ostří nad zemí při příchodu, řezu i návratu',()=>{
  const {world}=planForest(generate(661,9),readModels(binary('les')))
  const f=world.finds[336],ground=terrainSurface(),rng=random(world.seed^941328)
  for(let i=0;i<f.index;i++)rng()
  const angle=rng(),camera=new PerspectiveCamera(),rig=hands(),v=new Vector3()
  const blade=rig.right.children[1].children[0]
  const dx=ground(f.x+.17,f.z)-ground(f.x-.17,f.z)
  const dz=ground(f.x,f.z+.17)-ground(f.x,f.z-.17)
  assert.ok(Math.hypot(dx,dz)/.34>.55)
  let changed=false
  for(let i=0;i<8;i++){
    const yaw=Math.atan2(-dx,dz)+i*Math.PI/4
    const player={x:f.x-.72*Math.sin(yaw),z:f.z+.72*Math.cos(yaw),yaw,pitch:-.5}
    player.y=ground(player.x,player.z)+.55
    const stand=orchard(new Group(),{...world,finds:[f]},()=>angle)
    stand.move(player)
    const item=stand.items[0],pick=picking(rig,item,f,player,ground)
    const shift=Math.acos(Math.cos(rig.root.rotation.y+yaw))
    assert.ok(shift<=24*Math.PI/180+1e-6)
    if(shift>.1)changed=true
    for(const t of [.22,.29,.34,.39,.429,.475,.5205,.56,.612,.655,.705,.77,.81]){
      pick.update(t,camera)
      rig.root.updateMatrixWorld(true)
      // Sample the deformed glove vertices independently of the contact
      // proxies. Check every vertex on both sides of the cutting edge.
      for(const mesh of [rig.other,rig.hand,blade]){
        for(let j=0;j<mesh.geometry.attributes.position.count;j+=mesh===blade?1:47){
          mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld)
          assert.ok(v.y>=ground(v.x,v.z)-.002)
        }
      }
      if(t===.5205){
        const cut=item.model.children[0].geometry.userData.cut
        const center=new Vector3(cut.x,cut.height,cut.z)
        item.model.localToWorld(center)
        let gap=Infinity
        for(let j=2;j<blade.geometry.attributes.position.count;j+=6){
          blade.getVertexPosition(j,v).applyMatrix4(blade.matrixWorld)
          gap=Math.min(gap,v.distanceTo(center))
        }
        assert.ok(gap<.002)
      }
    }
    pick.end()
    stand.dispose()
  }
  assert.ok(changed)
})

test('Přiblížení na rovině ani přes překážku neotáčí směr sběru',()=>{
  const f=generate(661,9).finds[0],player={x:f.x,z:f.z+.7,y:1,yaw:0,pitch:-.5}
  const stand=orchard(new Group(),{finds:[f]},()=>.11)
  stand.move(player)
  const item=stand.items[0],rig={root:new Group(),right:new Group(),left:new Group()}
  const flat=terrainSurface()(f.x,f.z),slope=x=>flat+.55*(x-f.x)
  picking(rig,item,f,player,()=>flat)
  assert.equal(Math.abs(rig.root.rotation.y),0)
  picking(rig,item,f,player,slope)
  assert.ok(Math.abs(rig.root.rotation.y)>.1)
  const rocks=[-1,1].map(side=>({x:f.x+side*.12,z:f.z+.34,r:.055}))
  picking(rig,item,f,player,slope,rocks)
  assert.equal(Math.abs(rig.root.rotation.y),0)
  stand.dispose()
})
