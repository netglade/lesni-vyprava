import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Scene} from '../dist/vendor/three.module.min.js'
import {sprigModel,Sprigs} from '../dist/conifers.js'
import {Batch,sapling} from '../dist/forest.js'
import {random} from '../dist/ecology.js'

test('Jehličnany mají kolem prutu několik různě natočených řad jehlic i na horizontu',()=>{
  for(const pine of [true,false])for(const kind of ['lower','upper','young','tip','outer',...pine?[]:['pendant']]){
    for(let i=0;i<7;i++){
      const g=sprigModel(kind,pine,i),{position,uv,normal,flex,node}=g.attributes
      const axes=new Map()
      for(let j=0;j<position.count;j++){
        const t=node.getX(j),n=new Vector3().fromBufferAttribute(normal,j)
        assert.ok(Math.abs(n.length()-1)<1e-5)
        assert.ok(t>=0&&t<=1&&flex.getX(j)>=0)
        const u=uv.getX(j),v=uv.getY(j)
        if(u<0)continue
        assert.ok(u>0&&u<1&&v>0&&v<1)
        assert.equal(v<.5,pine)
        // The inner corner of a sector follows the actual rib, including
        // small sideways bends in the sapling model. Check all three axes.
        if(Math.abs((u*4)%1-.014)<1e-5&&Math.abs((v*4)%1-.036)<1e-5){
          const origin=new Vector3().fromBufferAttribute(position,j)
          if(!axes.has(t))axes.set(t,{origin,rows:[]})
          const axis=axes.get(t)
          assert.ok(origin.distanceTo(axis.origin)<1e-6)
          axis.rows.push(new Vector3().fromBufferAttribute(position,j+1).sub(origin).normalize())
        }
      }
      assert.ok(axes.size>0)
      for(const {rows} of axes.values()){
        assert.ok(rows.length>=3)
        assert.ok(rows[0].clone().cross(rows[1]).length()>.5)
      }
      for(const id of g.index.array)assert.ok(id<position.count)
      assert.deepEqual(g.attributes.position.array,sprigModel(kind,pine,i).attributes.position.array)
    }
  }
})

test('Tři úrovně větvičky sdílejí geometrii a vzdálený model má šest trojúhelníků',()=>{
  for(const pine of [true,false])for(const kind of ['lower','upper','young','tip','outer',...pine?[]:['pendant']]){
    const g=sprigModel(kind,pine,3),indices=g.index.array
    const {near,middle,far}=g.userData.sprigDetail
    assert.deepEqual(g.drawRange,{start:0,count:near})
    assert.equal(indices.length,near+middle+far)
    assert.ok(near>middle&&middle>far)
    assert.equal(far,6*3)
    const original=new Set(indices.subarray(0,near))
    for(const id of indices.subarray(near,near+middle)){
      assert.ok(original.has(id))
      assert.ok(g.attributes.uv.getX(id)>0)
    }
    const knots=new Set()
    for(const id of indices.subarray(near+middle)){
      assert.ok(!original.has(id))
      knots.add(g.attributes.node.getX(id))
    }
    assert.deepEqual(knots,new Set([0,1]))
  }
})

test('Mladý smrk má oblé a postupně se zužující nasazení s postranními výhony',()=>{
  for(let i=0;i<7;i++){
    const {position,uv,node}=sprigModel('young',false,i).attributes
    const rings=new Map(),shoots=new Set()
    for(let j=0;j<position.count;j++){
      const t=node.getX(j)
      if(uv.getX(j)>=0){
        if(t<.5)shoots.add(t)
        continue
      }
      if(!rings.has(t))rings.set(t,[])
      rings.get(t).push(new Vector3().fromBufferAttribute(position,j))
    }
    assert.ok(rings.size>=5&&shoots.size>=5)
    let previous=Infinity
    for(const [t,row] of rings){
      assert.ok(row.length>=6)
      const width=Math.max(...row.map(v=>v.distanceTo(row[0])))
      if(t===0)assert.ok(width>.036&&width<.06)
      if(t===1)assert.ok(width<.008)
      assert.ok(width<previous)
      previous=width
    }
  }
})

test('Podpůrný oblouk a boční výhon sdílejí polohu i výchylku ve větru',()=>{
  const batch=new Sprigs(false),meshes=[],scene=new Scene(),tone=[.76,.91,.85]
  const p=new Vector3(7,4,8),a=.62,length=1.12,rise=-.25,bow=-.096,twist=.414,t=.37
  const side=new Vector3(-Math.sin(a),0,Math.cos(a))
  const stem=p.clone().add(new Vector3(length*Math.cos(a),rise,length*Math.sin(a)).multiplyScalar(t))
    .addScaledVector(side,2*t*twist*length*.15)
  stem.y+=2*t*bow
  batch.add('lower',p,a,length,rise,.51,bow,.6,tone,twist)
  batch.add('pendant',stem,.2,.26,-.37,.169,-.05,.75,tone,0,t*.52)
  batch.flush(undefined,scene,meshes)
  const [base,tip]=meshes.map(m=>m.geometry)
  const {sprigAxis:axis,sprigRoot:root,sprigMid:mid}=base.attributes
  const from=attr=>new Vector3().fromBufferAttribute(attr,0)
  const start=from(root).addScaledVector(from(axis),t).addScaledVector(side,2*t*mid.getY(0))
  start.y+=2*t*mid.getX(0)
  assert.ok(start.distanceTo(from(tip.attributes.sprigRoot))<1e-6)
  assert.ok(Math.abs(tip.attributes.sprigRoot.getW(0)-t*.52)<1e-6)
  for(const m of meshes){
    assert.ok(m.geometry.boundingBox.containsPoint(stem))
    assert.equal(m.geometry.instanceCount,1)
  }
})

test('U smrčku zůstávají spodní větve téměř vodorovné a vrchol roste vzhůru',()=>{
  for(const height of [.53,1.66,3.4,4.7]){
    const fir=new Sprigs(false),wood=new Batch(true),rnd=random(1997)
    sapling({fir,wood},-1.56,20.28,height,.7,rnd,{shadow(){}})
    const scene=new Scene(),meshes=[]
    fir.flush(undefined,scene,meshes)
    const {sprigRoot:root,sprigAxis:axis}=meshes[0].geometry.attributes
    let low=0
    for(let i=0;i<axis.count-1;i++){
      const lateral=Math.hypot(axis.getX(i),axis.getZ(i))
      assert.ok(lateral>0&&Number.isFinite(axis.getY(i)))
      if(root.getY(i)-root.getY(0)<height*.36){
        assert.ok(Math.abs(axis.getY(i))<.2*lateral)
        low++
      }
    }
    assert.ok(low>=8)
    const top=axis.count-1
    assert.ok(axis.getY(top)>5*Math.hypot(axis.getX(top),axis.getZ(top)))
    assert.ok(wood.pos.every(Number.isFinite))
    // The positions of all subsequent saplings depend on this stream.
    const reference=random(1997)
    for(let i=0;i<1+4*(27+Math.floor(height*12));i++)reference()
    assert.equal(rnd(),reference())
  }
})

test('Patra malých smrčků se plynule zužují a mezi nimi zůstávají kratší výhony',()=>{
  for(const height of [.53,1.66,2.29,3.4,4.7])for(const seed of [123,4271,8188]){
    const main=[],tips=[]
    const fir={add(kind,p,a,len,rise){(kind==='young'?main:tips).push({y:p.y,len,rise})}}
    sapling({fir,wood:new Batch(true)},-1.56,20.28,height,.7,random(seed),{shadow(){}})
    const leader=main.pop()
    assert.ok(leader.rise>10*leader.len&&leader.y+leader.rise>main[0].y+.85*height)
    const groups=[]
    for(const {y,len} of main){
      const last=groups.at(-1)
      if(!last||y-last.y>.02*height)groups.push({y,len,count:1})
      else{last.len=Math.max(last.len,len);last.count++}
    }
    // Ignore isolated spurs between the main whorls.
    const levels=groups.filter(g=>g.count>=4)
    assert.ok(levels.length>=5&&tips.length>=3*(levels.length-1))
    for(let i=1;i<levels.length;i++){
      const lo=levels[i-1],hi=levels[i]
      assert.ok(hi.len<lo.len*1.04)
      assert.ok(tips.some(t=>t.y>lo.y&&t.y<hi.y&&t.len<lo.len))
    }
    assert.ok(levels.at(-1).len<.2*levels[0].len)
  }
})
