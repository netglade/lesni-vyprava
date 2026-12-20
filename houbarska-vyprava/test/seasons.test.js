import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from '../dist/vendor/three.module.min.js'
import {canopy} from '../dist/canopy.js'
import {Batch} from '../dist/forest.js'
import {random,elevation} from '../dist/ecology.js'
import {shoots} from '../dist/thicket.js'
import {litter} from '../dist/features.js'

function grow(type,month,compact){
  const x=-19.2,z=9.6,y=elevation(x,z),h=14
  const crown=Batch.crown(month,compact),wood=new Batch(true)
  crown.baseY=y
  const at=v=>new Vector3(x+.38*v,y+h*v,z+.19*v*v)
  canopy({type,x,y,z,h,r:.27},wood,crown,null,null,at,.24,.52,random(167),[1,.9,.8],(month-8)/3)
  const mesh=crown.mesh(undefined,new Scene())
  mesh.material.dispose()
  return {wood:wood.pos,...mesh.geometry.attributes}
}

// The order of surviving sprays and their vertex colours must stay intact.
function subset(fewer,more,from,to){
  const a=fewer.position.array,b=more.position.array
  assert.ok(a.length<b.length)
  let j=0
  for(let i=0;i<a.length;i+=3){
    while(j<b.length&&(a[i]!==b[j]||a[i+1]!==b[j+1]||a[i+2]!==b[j+2]))j+=3
    assert.ok(j<b.length)
    if(from)for(let k=0;k<3;k++)assert.equal(from.array[i+k],to.array[j+k])
    j+=3
  }
}

test('Září kombinuje srpnové a říjnové barvy stejných listů, opad nemění větve',()=>{
  for(const type of ['briza','buk','dub'])for(const compact of [false,true]){
    const [aug,sep,oct,nov]=[8,9,10,11].map(month=>grow(type,month,compact))
    for(const tree of [aug,oct,nov]){
      assert.deepEqual(tree.wood,sep.wood)
      assert.equal(tree.autumnTone,undefined)
    }
    assert.equal(sep.autumnTone.count,sep.position.count)
    assert.notDeepEqual(sep.autumnTone.array,sep.tone.array)
    subset(sep,aug,sep.tone,aug.tone)
    subset(oct,sep,oct.tone,sep.autumnTone)
    subset(nov,oct)
  }
})

test('Opad v podrostu zachová větvičky i polohu zbývajících listů v obou úrovních detailu',()=>{
  for(const kind of ['sapling','bilberry'])for(const far of [false,true]){
    const plants=[8,9,10,11].map(month=>shoots(kind,741,far,month))
    const twigs=({attributes:{uv,position}})=>{
      const points=[]
      for(let i=0;i<uv.count;i++)if(uv.getX(i)<0)points.push(...position.array.subarray(i*3,i*3+3))
      return points
    }
    for(let i=1;i<plants.length;i++){
      assert.deepEqual(twigs(plants[i]),twigs(plants[0]))
      subset(plants[i].attributes,plants[i-1].attributes)
    }
    for(const g of plants)g.dispose()
  }
})

test('Na zemi zůstávají zářijové listy na stejných místech i v říjnu',()=>{
  function fallen(month){
    const scene=new Scene()
    litter(scene,{seed:5347,month},{})
    return scene.children.map(m=>m.geometry.attributes.position.array)
  }
  const sep=fallen(9),oct=fallen(10)
  const tiles=new Map(oct.map(a=>[a[0],a]))
  let count=0,total=0
  for(const leaves of sep){
    const later=tiles.get(leaves[0])
    assert.deepEqual(leaves,later.subarray(0,leaves.length))
    count+=leaves.length
    total+=later.length
  }
  assert.ok(count>total*.54&&count<total*.61)
})
