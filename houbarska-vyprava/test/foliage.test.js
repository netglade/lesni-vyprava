import test from 'node:test'
import assert from 'node:assert/strict'
import {spray} from '../dist/foliage.js'
import {Vector3} from '../dist/vendor/three.module.min.js'

class Leaves {
  pos=[];points=[];faces=[]
  constructor(y){this.baseY=y}
  point(x,y,z,nx,ny,nz,u,v,tone,info,flex){
    const p=new Vector3(x,y,z)
    const normal=new Vector3(nx,ny,nz)
    assert.ok(Math.abs(normal.length()-1)<1e-6)
    assert.ok(Number.isFinite(x+y+z)&&u>0&&u<1&&v>0&&v<1)
    assert.ok(tone.every(c=>c>=0&&c<=2.5))
    assert.ok(flex>=0&&flex*180<=255)
    const tile=Math.floor(u*4)+(3-Math.floor(v*4))*4
    this.points.push({p,normal,u,v,tile,flex})
    this.pos.push(x,y,z)
  }
  quad(...ids){
    assert.equal(new Set(ids).size,4)
    assert.equal(new Set(ids.map(i=>this.points[i].tile)).size,1)
    this.faces.push(ids)
  }
}

function shoot(slot,kind,y,i,length=.67){
  const batch=new Leaves(0),p=new Vector3(3.12,y,-1.7)
  const angle=i*.127,rise=slot===3?-.63:.21,roll=Math.sin(i)*1.25
  spray(batch,slot,p,angle,length,rise,length*.39,.062,roll,[1.12,.84,.9],.41,kind)
  return batch
}

test('Buk, dub a bříza mají vlastní větve i samostatné listy, výřezy nepřekračují okraje polí',()=>{
  const variants=[
    [0,undefined,[0,10,11]], [1,undefined,[1,4,5,15]], [1,'dub',[6,7,14]],
    [2,undefined,[2,12]], [3,undefined,[3,8,9,13]]
  ]
  for(const [slot,kind,expected] of variants){
    const seen=new Set()
    for(let i=0;i<80;i++){
      const b=shoot(slot,kind,8,i)
      for(const {tile} of b.points)seen.add(tile)
      assert.ok(b.faces.length>0)
      assert.equal(b.points[0].flex,0)
    }
    assert.deepEqual(seen,new Set(expected))
  }
})

test('Řapíky nízké břízy vyrůstají z tenkých prutů a ve větru sledují stejné uzly',()=>{
  const b=shoot(3,undefined,3,7,.38)
  assert.deepEqual(b,shoot(3,undefined,3,7,.38))
  const rings=[],buds=[],spans=[]
  for(let i=0;i<b.points.length;){
    const v=b.points[i]
    assert.equal(v.tile,13)
    if(Math.abs(v.u-(.25+10/3072))<1e-6){
      const ring=b.points.slice(i,i+3)
      const p=ring.reduce((sum,q)=>sum.add(q.p),new Vector3()).divideScalar(3)
      rings.push({p,flex:v.flex})
      i+=3
    }else{
      const root=b.points[i+2],tip=b.points[i+3]
      buds.push(root)
      assert.ok(tip.flex>root.flex)
      spans.push(root.p.distanceTo(tip.p))
      i+=6
    }
  }
  assert.ok(buds.length>=12&&rings.length>=12)
  assert.ok(spans.every(span=>span>.051&&span<.113))
  assert.ok(spans.some(span=>span>.10))
  assert.equal(rings[0].flex,0)
  for(const bud of buds)assert.ok(rings.some(r=>r.p.distanceTo(bud.p)<1e-6&&r.flex===bud.flex))
})

test('Osa smrkových ploch se při stáčení neodchýlí od závěsu jehličí',()=>{
  for(const length of [.53,1.08])for(let i=0;i<25;i++){
    const {points}=shoot(0,undefined,9,i,length)
    const a=i*.127,n=points.length/3,dx=Math.cos(a),dz=Math.sin(a)
    for(let j=0;j<3;j++){
      const t=j/2,expected=new Vector3(3.12+dx*t*length,9+t*.21,-1.7+dz*t*length)
      if(j===1)expected.add(new Vector3(-dz*.41*length*.15,.062,dx*.41*length*.15))
      const q=points[j*n],r=points[j*n+n-1]
      const along=q.tile===10?.30:q.tile===11?.51:.5
      const axis=n===3?points[j*n+1].p:q.p.clone().lerp(r.p,.5+(along-.5)*(1-t)/.986)
      assert.ok(expected.distanceTo(axis)<1e-6)
    }
  }
})
