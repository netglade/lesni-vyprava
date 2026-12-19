import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,random,elevation,pathDist} from '../dist/ecology.js'
import {addTree} from '../dist/trees.js'
import {rhizosphere,rootPlan} from '../dist/roots.js'

function tree(type,h,r,x,z,finds=[],key=1781){
  const vertices=[],shoots=[],faces=[]
  const wood={
    pos:[],quad(...v){faces.push(v)},wood(){},
    point(x,y,z,nx,ny,nz,u,v,tone,info){
      this.pos.push(x,y,z)
      vertices.push({x,y,z,nx,ny,nz,u,v,info})
    }
  }
  const crown={spray(slot,point){shoots.push(point.clone())}}
  const fir={add(kind,p,a,run,rise){shoots.push({x:p.x+run*Math.cos(a),y:p.y+rise,z:p.z+run*Math.sin(a)})}}
  const t={type,h,r,x,z,y:elevation(x,z)}
  const site=rhizosphere({trees:[t],finds},{add(){}})
  const rings=addTree(t,wood,crown,fir,random(key),.59,{shadow(){}},fir,site)
  return {vertices,shoots,rings,faces}
}

test('Průřezy, kůra i normály kořenů navazují na patu stromu a větve sahají k vrcholu',()=>{
  for(const species of ['briza','dub','buk','smrk','borovice']){
    for(const [h,r,x,z] of [[6.5,.115,-17.2,36.4],[15.2,.34,38.2,8.43],[19.1,.42,-35.41,-12.81]]){
      const {vertices,shoots,rings,faces}=tree(species,h,r,x,z)
      const trunk=vertices.slice(0,rings[0].length+1)
      const collar=vertices.filter(v=>v.u>=2&&v.info[3]===0)
      const span=h<9?7:9
      assert.equal(collar.length%span,0)
      assert.ok(collar.length/span>=(h<9?3:4)&&collar.length/span<=(h<9?4:6))
      assert.equal(trunk.length,collar.length+1)
      for(let j=0;j<collar.length;j++){
        for(const key of ['x','y','z','nx','ny','nz','v'])assert.equal(collar[j][key],trunk[j][key])
        assert.ok(Math.abs(collar[j].u-trunk[j].u-3)<1e-8)
        assert.deepEqual(collar[j].info,trunk[j].info)
        if(j%span===0||j%span===span-1)assert.ok(collar[j].y<elevation(collar[j].x,collar[j].z))
      }
      for(const key of ['x','y','z','nx','ny','nz','v'])assert.equal(trunk[0][key],trunk.at(-1)[key])
      assert.ok(Math.abs(trunk.at(-1).u-trunk[0].u-1)<1e-8)
      for(const v of vertices){
        assert.ok(Number.isFinite(v.x+v.y+v.z+v.u+v.v))
        assert.ok(Math.abs(Math.hypot(v.nx,v.ny,v.nz)-1)<1e-5)
        if(v.info)assert.ok(v.info.length===4&&v.info.every(c=>c>=0&&c<=1))
      }
      // A boundary edge lying on the far end of a root must disappear in
      // the ground. Keep the inner end of each secondary fork inside its parent.
      const last=new Set(),first=new Set()
      for(const [a,b,c,d] of faces){
        if(vertices[a].u<2)continue
        first.add(a);first.add(b);last.add(c);last.add(d)
      }
      assert.ok(last.size>100)
      for(const i of last)if(!first.has(i)){
        const v=vertices[i]
        assert.ok(v.y<elevation(v.x,v.z)-.015)
      }
      assert.ok(shoots.length>75)
      assert.ok(Math.max(...shoots.map(p=>p.y))>elevation(x,z)+.97*h)
    }
  }
})

test('Koruna mladé borovice začíná nízko a s výškou stromu odkrývá kmen',()=>{
  for(const key of [167,1945,4271,8188]){
    const base=(h,x=20,z=11)=>{
      const {shoots}=tree('borovice',h,.017*h,x,z,[],key)
      const heights=shoots.map(p=>p.y-elevation(x,z))
      assert.ok(Math.max(...heights)>h)
      return Math.min(...heights)
    }
    const small=base(4.5)/4.5,medium=base(6.1)/6.1,tall=base(8.5)/8.5
    assert.ok(small<.3&&small<medium&&medium<tall&&tall<base(14)/14)
    assert.ok(pathDist(-15,38)<2.8)
    assert.ok(base(4.5,-15,38)>2.1)
  }
})

test('Kmen, kořeny a větvení jsou po opětovném vygenerování shodné',()=>{
  const make=()=>tree('smrk',14.28,.328,7.44,12.41)
  assert.deepEqual(make(),make())
})

test('Odhalené kořeny se zanoří před plodnicemi a nepřekryjí střed pěšiny',()=>{
  const make=f=>tree('smrk',19.1,.42,-35.41,-12.81,f).vertices.filter(v=>v.u>=2)
  const tip=make([]).filter(v=>v.info[3]===1&&v.y>elevation(v.x,v.z)+.025&&pathDist(v.x,v.z)>1)
    .sort((a,b)=>Math.hypot(b.x+35.41,b.z+12.81)-Math.hypot(a.x+35.41,a.z+12.81))[0]
  assert.ok(tip)
  const find={x:tip.x,z:tip.z,scale:1}
  const roots=make([find])
  assert.ok(roots.some(v=>Math.hypot(v.x-find.x,v.z-find.z)<.2))
  for(const v of roots)if(Math.hypot(v.x-find.x,v.z-find.z)<.2||pathDist(v.x,v.z)<.2)
    assert.ok(v.y<elevation(v.x,v.z))
})

test('Oblouky mají souvislý spodní plášť a vznikají jen u části silných buků a smrků',()=>{
  const world=generate(661,9)
  let count=0,exposed=false
  for(const t of world.trees){
    const key=world.seed^Math.imul(t.index+1,74287)
    const seed=(random(key)()*4294967296)^Math.round(t.x*193195+t.z*718273)
    const plans=rootPlan(t,seed)
    if(!plans.some(f=>f.arch))continue
    count++
    assert.ok(['buk','smrk'].includes(t.type)&&t.r>.285&&pathDist(t.x,t.z)>2.35)
    assert.equal(plans.filter(f=>f.arch).length,1)
    const {vertices,faces}=tree(t.type,t.h,t.r,t.x,t.z,world.finds,key)
    const underside=new Set()
    vertices.forEach((v,i)=>{
      if(v.u>=2&&v.info[0]<.5&&v.ny<-.7){
        underside.add(i)
        if(v.y-elevation(v.x,v.z)>.075)exposed=true
      }
    })
    assert.ok(underside.size>20)
    const edges=new Map()
    for(const face of faces)for(let k=0;k<4;k++){
      const a=face[k],b=face[(k+1)%4]
      if(!underside.has(a)&&!underside.has(b))continue
      const edge=Math.min(a,b)+':'+Math.max(a,b)
      edges.set(edge,(edges.get(edge)??0)+1)
    }
    for(const [edge,n] of edges)if(n!==2){
      // The only open edges are buried at the ends of the arch.
      for(const index of edge.split(':')){
        const v=vertices[index]
        assert.ok(v.y<elevation(v.x,v.z))
      }
    }
  }
  assert.ok(exposed&&count>0&&count<world.trees.length*.06)
})
