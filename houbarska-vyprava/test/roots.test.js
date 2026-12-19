import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,random,elevation,pathDist} from '../dist/ecology.js'
import {rhizosphere,rootPlan} from '../dist/roots.js'
import {addTree} from '../dist/trees.js'

// Capture the same indices that the renderer receives. A separately inserted
// cylinder can touch every visible point and still fail the connectivity test.
function capture(world,t){
  const vertices=new Map(),faces=[],moss=[]
  const wood={
    pos:[],wood(){},
    point(x,y,z,nx,ny,nz,u,v,tone,info){
      if(u>2&&info)vertices.set(this.pos.length/3,{x,y,z,u,v,info,h:y-elevation(x,z)})
      this.pos.push(x,y,z)
    },
    quad(...f){if(vertices.has(f[0]))faces.push(f)}
  }
  const leaves={pos:[],quad(){},point(){},spray(){},add(){}}
  const site=rhizosphere(world,{add(p,n,size){moss.push({p,n:n.clone(),size})}})
  const key=world.seed^Math.imul(t.index+1,74287)
  const seed=(random(key)()*4294967296)^Math.round(t.x*193195+t.z*718273)
  addTree(t,wood,leaves,leaves,random(key),.59,{shadow(){}},leaves,site)
  return {vertices,faces,moss,plan:rootPlan(t,seed)}
}

test('Odbočky tvoří s hlavním kořenem jediný povrch a volné okraje končí v půdě',()=>{
  const world=generate(661,9)
  let junctions=0,above=0
  for(const t of world.trees.slice(0,51)){
    const {vertices,faces,plan}=capture(world,t)
    if(plan.some(f=>f.arch))continue
    const adj=new Map(),edges=new Map()
    for(const i of vertices.keys())adj.set(i,new Set())
    for(const face of faces)for(let j=0;j<4;j++){
      const a=face[j],b=face[(j+1)%4]
      adj.get(a).add(b);adj.get(b).add(a)
      const key=Math.min(a,b)+':'+Math.max(a,b)
      if(!edges.has(key))edges.set(key,{a,b,n:0})
      const edge=edges.get(key)
      if(edge.n)assert.equal(edge.a,b)
      edge.n++
    }
    for(const {a,b,n} of edges.values()){
      assert.ok(n<=2)
      if(n===2)continue
      const p=vertices.get(a),q=vertices.get(b)
      if(p.info[3]===0&&q.info[3]===0)continue
      assert.ok(p.h<0&&q.h<0)
    }
    const seen=new Set()
    let count=0
    for(const [index,neighbours] of adj){
      if(neighbours.size>4)junctions++
      if(seen.has(index))continue
      count++
      const stack=[index]
      let collar=0
      while(stack.length){
        const i=stack.pop()
        if(seen.has(i))continue
        seen.add(i)
        const v=vertices.get(i)
        if(v.info[3]===0)collar++
        if(v.h>.012)above++
        for(const j of adj.get(i))if(!seen.has(j))stack.push(j)
      }
      assert.equal(collar,plan[0].parts+1)
    }
    assert.equal(count,plan.length)
  }
  assert.ok(junctions>10&&above>500)
})

test('Na svahu se viditelné hřbety nepřeklápějí a mech zůstává na kůře',()=>{
  const world=generate(51468,8)
  let mossCount=0
  for(const t of [...world.trees.slice(0,16),...world.trees.slice(638,643)]){
    const {vertices,faces,moss,plan}=capture(world,t)
    if(plan.some(f=>f.arch))continue
    for(const face of faces){
      for(const [i,j,k] of [[0,1,3],[1,2,3]]){
        const p=vertices.get(face[i]),q=vertices.get(face[j]),r=vertices.get(face[k])
        if(p.info[3]<.3||Math.min(p.h,q.h,r.h)<.001)continue
        const area=(q.z-p.z)*(r.x-p.x)-(q.x-p.x)*(r.z-p.z)
        assert.ok(area>0)
      }
    }
    const bark=new Set([...vertices.values()].map(v=>[v.x,v.y,v.z].join(',')))
    for(const {p,n,size} of moss){
      if(!bark.has([p.x,p.y,p.z].join(',')))continue // Other tufts grow on the trunk.
      assert.ok(size>0&&size<=.15&&Math.abs(n.length()-1)<1e-6)
      assert.ok(p.y>elevation(p.x,p.z)&&pathDist(p.x,p.z)>.2)
      mossCount++
    }
  }
  assert.ok(mossCount>0)
})
