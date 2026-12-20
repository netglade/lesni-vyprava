import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from '../dist/vendor/three.module.min.js'
import {Batch} from '../dist/forest.js'
import {random,elevation} from '../dist/ecology.js'
import {addTree} from '../dist/trees.js'
import {DistantWood,selectWood} from '../dist/wood-lod.js'

function stand(detail,compact=false){
  const wood=new Batch(true,false,compact)
  if(detail)wood.distant=new DistantWood()
  for(const [i,type] of ['smrk','dub','buk','briza','borovice'].entries()){
    const x=3*i-7,z=12,y=elevation(x,z)
    const t={type,x,y,z,h:i===1?7:16,r:i===1?.13:.34}
    if(!i)t.growth={broken:true,edge:0,dense:0}
    addTree(t,wood,{spray(){},month:9},{add(){}},random(895+i),1/3,{shadow(){}})
  }
  return wood.mesh(undefined,new Scene()).geometry
}

test('Vzdálené dřevo používá stejné vrcholy a nemění plný model pro focení a stíny',()=>{
  for(const compact of [false,true]){
    const full=stand(false,compact),g=stand(true,compact)
    for(const [name,attr] of Object.entries(full.attributes)){
      assert.deepEqual(g.attributes[name].array,attr.array)
    }
    const count=full.index.count
    assert.deepEqual(g.drawRange,{start:0,count})
    assert.deepEqual(g.index.array.subarray(0,count),full.index.array)
    const low=g.index.array.subarray(count)
    assert.ok(low.length>0&&low.length<count/2)
    assert.equal(low.length%3,0)
    for(const id of low)assert.ok(id<g.attributes.position.count)
    const index=g.index,version=index.version
    for(const [distance,far] of [[13,false],[20,true],[13,true],[11,false],[60,true],[0,false]]){
      selectWood(g,distance)
      assert.deepEqual(g.drawRange,far?{start:count,count:low.length}:{start:0,count})
      assert.equal(g.index,index)
      assert.equal(g.index.version,version)
    }
  }
})

test('Pata zjednodušeného kmene navazuje na okraje i hřbet každého kořene',()=>{
  for(const parts of [6,8]){
    const d=new DistantWood(),sides=4*(parts+1),stride=sides+1
    d.stem(0,6,sides,parts)
    const stem=new Set(d.indices.filter(i=>i<stride))
    for(let i=0;i<4;i++){
      const root=new DistantWood(),base=i*(parts+1)
      root.root(base,7,parts)
      const join=new Set(root.indices.filter(j=>j<=base+parts))
      assert.deepEqual(join,new Set([base,base+parts/2,base+parts]))
      for(const j of join)assert.ok(stem.has(j))
    }
    assert.ok(stem.has(sides))
  }
})
