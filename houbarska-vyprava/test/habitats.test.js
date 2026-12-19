import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,opening,pathDist,terrainSurface,clearing} from '../dist/ecology.js'
import {footprints} from '../dist/groundcover.js'
import {forestFloor} from '../dist/litter-field.js'
import {meadowPlants} from '../dist/meadow.js'

test('Příměsi korun a rozhraní paseky jsou spojité i přes hrany dlaždic',()=>{
  const {trees}=generate(5347,9)
  const left=forestFloor(trees,-20,0,120),right=forestFloor(trees,0,0,24)
  for(let i=0;i<=24;i++){
    const a=4*(i*5*121+120),b=4*i*25
    assert.deepEqual(left.grove.slice(a,a+4),right.grove.slice(b,b+4))
  }
  for(let z=-20;z<5;z+=.025){
    assert.ok(Math.abs(opening(0,z)-opening(0,z+.025))<.02)
  }
  assert.equal(opening(0,-8),1)
  assert.equal(opening(0,25),0)
})

test('Tráva, laty a květy drží kořeny v terénu, pěšina a houby zůstávají volné',()=>{
  const w=generate(5347,9),blocks=footprints(),caps=footprints(),ground=terrainSurface()
  for(const t of [...w.trees,...w.rocks])blocks.add(t.x,t.z,t.r)
  for(const f of w.finds)caps.add(f.x,f.z,.075+.068*f.scale)
  const count={},sizes=new Set()
  meadowPlants(w,blocks,(kind,x,y,z,s,width,dry)=>{
    assert.ok(Math.abs(y+.009-ground(x,z))<1e-6)
    assert.ok(pathDist(x,z)>.48&&!blocks.near(x,z,0))
    assert.ok(s>0&&width>0&&dry>=0&&dry<=1)
    assert.ok(!caps.near(x,z,kind==='grass'?0:.42))
    if(clearing(x,z)>10.45)assert.ok(kind==='grass'||kind==='straw')
    else{
      count[kind]=(count[kind]||0)+1
      if(kind==='grass')sizes.add(Math.floor(s*5))
    }
  })
  assert.ok(count.grass>3500&&sizes.size>=6&&count.straw>80)
  for(const k of ['daisy','violet','yellow'])assert.ok(count[k]>30)
  let flowers=0
  meadowPlants({...w,month:11},blocks,kind=>{if(kind!=='grass'&&kind!=='straw')flowers++})
  assert.equal(flowers,0)
})
