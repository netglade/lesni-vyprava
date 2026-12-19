import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from '../dist/vendor/three.module.min.js'
import {random,elevation} from '../dist/ecology.js'
import {canopy} from '../dist/canopy.js'
import {bough,deadwood} from '../dist/branches.js'

class Capture {
  pos=[];uv=[];material=[];sprays=[];triangles=0
  point(x,y,z,nx,ny,nz,u,v,tone){
    assert.ok(Number.isFinite(x+y+z+u+v+tone[0]+tone[1]+tone[2]))
    assert.ok(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-5)
    this.pos.push(x,y,z)
    this.uv.push(u,v)
    this.material.push(tone[0])
  }
  quad(a,b,c,d){
    assert.ok(Math.min(a,b,c,d)>=0&&Math.max(a,b,c,d)<this.pos.length/3)
    this.triangles+=2
  }
  add(kind,p,a,length,rise,width,bow,roll,color,twist=0,wind=0){
    assert.ok(['tip','pendant'].includes(kind))
    assert.ok(Number.isFinite(wind)&&wind>=0&&wind<=.52)
    this.spray(kind,p,a,length,rise,width,bow,roll,color,twist)
  }
  spray(slot,p,a,length,rise,width,bow,roll,color,twist,tree){
    assert.ok(Number.isFinite(p.x+p.y+p.z+a+rise+length+width+bow+roll+twist)&&length>0&&width>0)
    assert.ok(color.every(Number.isFinite))
    this.sprays.push({slot,p,length,rise,width,roll,tree})
    this.triangles+=4
  }
}

function generate(type,h,seed=167){
  const x=17.4,z=-15.3,y=elevation(x,z)
  const t={type,x,y,z,h,r:h*.021}
  const bufs=Array.from({length:4},()=>new Capture())
  const at=v=>new Vector3(x+.38*v,y+h*v,z+.19*v*v)
  canopy(t,...bufs,at,type==='borovice'?.6:.24,.52,random(seed),[1,.9,.8],.5)
  return bufs
}

test('Koruny používají větvení své dřeviny a samostatné koncové výhony',()=>{
  for(const [type,slot] of [['dub',1],['buk',1],['briza',3],['smrk',0],['borovice',2]]){
    const [wood,crown,fir,pine]=generate(type,16)
    assert.ok(wood.triangles>400)
    assert.ok(crown.sprays.length>100)
    assert.ok(crown.sprays.every(s=>s.slot===slot))
    assert.ok(crown.sprays.every(s=>s.tree===(type==='dub'?'dub':undefined)))
    assert.equal(fir.triangles>0,type==='smrk')
    assert.equal(pine.triangles>0,type==='borovice')
    for(const tips of [fir,pine])assert.ok(tips.sprays.every(s=>s.length>0&&s.width>0))
    if(type==='briza')assert.ok(crown.sprays.some(s=>s.rise< -s.length))
    if(type==='borovice')assert.ok(crown.sprays.every(s=>s.rise>0))
  }
})

test('Smrk nese téměř vodorovné postranní větévky a vzpřímenou špičku',()=>{
  for(const height of [6,17,23]){
    for(const seed of [167,891,514,2057]){
      const [,crown,fir]=generate('smrk',height,seed)
      const laterals=fir.sprays.slice(0,-8)
      for(const row of [crown.sprays,laterals]){
        const flat=row.filter(s=>Math.abs(s.rise)<.35*s.length)
        assert.ok(flat.length>.82*row.length)
        assert.ok(row.some(s=>s.rise<0)&&row.some(s=>s.rise>0))
      }
      assert.ok(fir.sprays.slice(-8).every(s=>s.rise>s.length))
    }
  }
})

test('Výhony vyrůstají podél celé větve a nesbíhají se do hvězdic',()=>{
  for(const type of ['dub','buk','briza','smrk','borovice']){
    for(const h of [6,17]){
      const [,crown]=generate(type,h)
      const points=crown.sprays.map(({p})=>p.toArray().map(c=>c.toFixed(5)).join('/'))
      assert.equal(new Set(points).size,points.length,type)
    }
  }
})

test('Bříza má horní patro i převislý lem, dub roste strměji než buk',()=>{
  const slopes=type=>[167,891,514].flatMap(seed=>generate(type,17,seed)[1].sprays)
  const fraction=(sprays,match)=>sprays.filter(match).length/sprays.length
  const flat=s=>Math.abs(s.rise)<.42*s.length&&Math.cos(s.roll)>.7
  const birch=slopes('briza')
  assert.ok(fraction(birch,flat)>.4)
  assert.ok(fraction(birch,s=>s.rise<-.8*s.length)>.23)
  assert.ok(fraction(slopes('buk'),flat)>.85)
  assert.ok(fraction(slopes('dub'),s=>s.rise>.3*s.length)>.23)
})

test('Větvení je stálé v jedné výpravě a mladší koruny mají méně geometrie',()=>{
  for(const type of ['dub','buk','briza','smrk','borovice']){
    const count=b=>b.reduce((n,buf)=>n+buf.triangles,0)
    const mature=generate(type,17)
    assert.deepEqual(mature,generate(type,17))
    assert.notDeepEqual(mature[1].sprays[0],generate(type,17,168)[1].sprays[0])
    assert.ok(count(generate(type,6))<count(mature))
  }
})

test('Každý lom má uzavřenou hranu, tupý konec a odlišnou kresbu dřeva',()=>{
  let found=0
  for(const type of ['smrk','borovice','buk','dub','briza']){
    const t={type,x:13,y:.4,z:9,h:15,r:.34}
    const wood=new Capture(),at=u=>new Vector3(t.x,t.y+u*t.h,t.z)
    deadwood({wood,at,t,phase:2.61,low:.41,young:false,bark:[1,.8,.82]})
    const point=i=>new Vector3().fromArray(wood.pos,i*3)
    for(let i=0;i<wood.material.length;i++){
      if(wood.material[i]<4)continue
      const first=i
      while(i+1<wood.material.length&&wood.material[i+1]>=4)i++
      const sides=i-first-1,center=point(i)
      assert.ok(sides>=6&&sides%2===0)
      for(let j=first;j<i;j++){
        assert.ok(point(j).equals(point(j-sides-1)))
        assert.ok(point(j).distanceTo(center)>.001)
        assert.ok(wood.uv[j*2]>=0&&wood.uv[j*2]<=1)
        assert.ok(wood.uv[j*2+1]>=0&&wood.uv[j*2+1]<=1)
      }
      assert.ok(point(first).distanceTo(point(i-1))<1e-8)
      found++
    }
  }
  assert.ok(found>=10)
})

test('Odbočky vycházejí ze skutečného oblouku a ne z přímé spojnice uzlů',()=>{
  const wood=new Capture(),t={type:'dub',r:.4,h:17,x:0,y:0,z:0}
  const keys=[new Vector3(0,4,0),new Vector3(1,5,0),new Vector3(3,5.1,.4),new Vector3(3.35,7,.2)]
  const path=bough({t,wood,bark:[1,.8,.8],at:u=>new Vector3(0,u*t.h,0)},keys,[.13,.09,.05,.01],6,true)
  const p=path(1,.5)
  assert.ok(p.distanceTo(keys[1].clone().lerp(keys[2],.5))>.05)
  const around=[]
  for(let i=0;i<wood.pos.length;i+=3){
    const q=new Vector3().fromArray(wood.pos,i)
    if(q.distanceTo(p)<.12)around.push(q)
  }
  assert.ok(around.length>=6)
  assert.ok(path(1,0).equals(keys[1]))
  assert.ok(path(1,1).distanceTo(keys[2])<1e-8)
})
