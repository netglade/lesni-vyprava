import test from 'node:test'
import assert from 'node:assert/strict'
import {trail,cross,loopRadius,pathDist,treadAt,terrainSurface,generate,random,elevation} from '../dist/ecology.js'
import {gravel} from '../dist/forest.js'
import {Scene} from '../dist/vendor/three.module.min.js'
import {rhizosphere} from '../dist/roots.js'
import {addTree} from '../dist/trees.js'

test('Proměnlivé okraje a prohlubně sledují osy obou pěšin i okruhu',()=>{
  const widths=[],pits=[],fades=[]
  for(let i=0;i<500;i++){
    const u=i/5-50,a=i*Math.PI/250,r=loopRadius(a)
    for(const [x,z] of [[trail(u),u],[u,cross(u)],[r*Math.cos(a),r*Math.sin(a)]]){
      const {edge,hollow,fade}=treadAt(x,z)
      assert.ok(edge<1e-10)
      assert.ok(hollow>=0&&hollow<=1&&fade>=0&&fade<=1)
      assert.equal(treadAt(x,z,1).hollow,0)
      widths.push(1/treadAt(x,z,1).edge)
      pits.push(hollow)
      fades.push(fade)
    }
  }
  assert.ok(Math.min(...widths)>=.3&&Math.max(...widths)<.8)
  assert.ok(Math.max(...widths)-Math.min(...widths)>.3)
  assert.ok(Math.max(...pits)>.85&&Math.max(...fades)>.85)
})

test('Kamínky mají okraj pod povrchem a nezasahují do porostu s nálezy',()=>{
  const scene=new Scene(),ground=terrainSurface()
  gravel(scene,{},{seed:89})
  assert.ok(scene.children.length>0)
  for(const mesh of scene.children){
    const p=mesh.geometry.attributes.position
    assert.ok(mesh.geometry.index.array.every(i=>i<p.count))
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),h=p.getY(i)-ground(x,z)
      assert.ok(pathDist(x,z)<1)
      if(i%13===0)assert.ok(h>0&&h<.05)
      else if(i%13%2===0)assert.ok(h<0)
    }
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})

test('Odhalené kořeny smrku se zanoří před středem vyšlapané stopy',()=>{
  const world=generate(89,9),site=rhizosphere(world,{add(){}})
  const tree=world.trees.find(t=>Math.hypot(t.x+2.6,t.z-11.35)<.1)
  const empty={pos:[],quad(){},point(){},wood(){},spray(){},add(){}}
  let visible=0
  const wood={...empty,point(x,y,z,nx,ny,nz,u,v,tone,info){
    if(u<2||!info)return
    const d=pathDist(x,z),h=y-elevation(x,z)
    if(d<.2)assert.ok(h<0)
    if(d<.53&&h>.01)visible++
  }}
  addTree(tree,wood,empty,empty,random(world.seed^Math.imul(tree.index+1,74287)),1/3,{shadow(){}},empty,site)
  assert.ok(visible>5)
})
