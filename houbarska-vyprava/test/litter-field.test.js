import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from '../dist/vendor/three.module.min.js'
import {generate,elevation,moisture,pathDist,area} from '../dist/ecology.js'
import {litterWeights,mossCover} from '../dist/light.js'
import {forestFloor,needleCover,floorSample} from '../dist/litter-field.js'
import {forestDuff} from '../dist/duff.js'

const standing=(type,x,z)=>({type,x,z,r:.31,h:16,y:elevation(x,z)})
const close=(a,b)=>assert.ok(Math.abs(a-b)<.000001)

test('Opad na hranách terénu navazuje i při změně velikosti trojúhelníků',()=>{
  const {trees}=generate(661,9)
  const left=forestFloor(trees,-20,20,120)
  const right=forestFloor(trees,0,20,120)
  const coarse=forestFloor(trees,0,20,24)
  const cover=needleCover(trees)
  for(let j=0;j<=120;j++){
    assert.deepEqual(left(121*j+120),right(121*j))
    assert.equal(left.stand[121*j+120],right.stand[121*j])
    if(j%5===0)assert.equal(right.stand[121*j],coarse.stand[25*j/5])
    if(j%5===0)right(121*j).forEach((value,k)=>close(value,coarse(25*j/5)[k]))
    for(let i=0;i<=120;i+=4){
      const [b,f,p]=right(121*j+i)
      assert.ok(Math.min(b,f,p)>=0&&Math.max(b,f,p)<=1)
      close(f+p-f*p,cover(i/6,20+j/6))
      const stand=floorSample(trees,i/6,20+j/6)[3]
      assert.ok(Math.abs(stand-right.stand[121*j+i]/255)<=.501/255)
    }
  }
})

test('Souvislá vrstva pod sousedními jehličnany se mimo koruny ztrácí',()=>{
  const spruce=standing('smrk',3,5),pine=standing('borovice',7,5)
  const both=[spruce,pine,standing('buk',16,15)]
  const cover=needleCover(both),sample=forestFloor(both,0,0,120)
  assert.ok(cover(5,5)>.84)
  assert.ok(cover(5,5)>needleCover([spruce])(5,5))
  assert.equal(cover(16,15),0)
  assert.equal(cover(-12,39),0)
  const [leaves,fir,needles]=sample((121*15+16)*6)
  assert.ok(leaves>.87)
  assert.equal(fir+needles,0)
})

test('Krátké smrkové jehličí se liší od delších párových jehlic borovice',()=>{
  function shoots(type){
    const t=standing(type,-12,-15),scene=new Scene()
    const duff=forestDuff(scene,{trees:[t],finds:[],rocks:[],month:9,seed:661},{})
    duff.move(t)
    let count=0,pairs=0,last=null
    for(const mesh of scene.children){
      const {position:p,uv}=mesh.geometry.attributes
      for(let i=0;i<uv.count;i++){
        if(uv.getY(i)!==-2||uv.getX(i)!==-1)continue
        const end=uv.getY(i+2)===-3?i+2:i+4
        const middleX=k=>(p.getX(k)+p.getX(k+1))*.5
        const middleZ=k=>(p.getZ(k)+p.getZ(k+1))*.5
        const x=middleX(i),z=middleZ(i)
        const length=Math.hypot(middleX(end)-x,middleZ(end)-z)
        if(type==='smrk')assert.ok(length>.0089&&length<.0241)
        else assert.ok(length>.025&&length<.075)
        if(last&&Math.hypot(last.x-x,last.z-z)<.00001)pairs++
        last={x,z}
        count++
      }
    }
    duff.dispose()
    assert.ok(count>1000)
    return pairs/count
  }
  assert.equal(shoots('smrk'),0)
  assert.ok(shoots('borovice')>.25)
})

test('Souvislé suché jehličí vyžaduje hustý porost, ve vlhku převažuje mech',()=>{
  const solitary=[standing('smrk',0,0)]
  const dense=[...solitary,standing('smrk',0,2),standing('smrk',-2,0),standing('smrk',0,-2)]
  const one=floorSample(solitary,0,0),many=floorSample(dense,0,0)
  assert.ok(one[1]>.95&&many[1]>.95)
  assert.ok(one[3]<.3&&many[3]>.76)
  assert.deepEqual(litterWeights(0,0,.1,one[3],0),[0,1,0])
  assert.deepEqual(litterWeights(0,0,.1,many[3],0),[1,0,0])
  assert.deepEqual(litterWeights(0,0,.97,many[3],0),[0,0,1])
  assert.ok(litterWeights(0,0,.1,many[3],1)[0]<.4)
  let prev=null
  for(let w=0;w<=1;w+=.004){
    const weights=litterWeights(5,14,w,.87,0)
    close(weights[0]+weights[1]+weights[2],1)
    if(prev){
      assert.ok(weights[0]<=prev[0]&&weights[2]>=prev[2])
      assert.ok(weights.every((v,i)=>Math.abs(v-prev[i])<.03))
    }
    prev=weights
  }
})

test('Ve smrčinách převažuje smíšený opad a mechové polštáře sledují vláhu',()=>{
  for(const seed of [661,67]){
    const {trees}=generate(seed,9),scores=[0,0,0]
    let hits=0,wet=0,wetMoss=0,dry=0,dryMoss=0
    for(let x=-52;x<=52;x++)for(let z=-52;z<=52;z++){
      if(x*x+z*z>52**2||area(x,z)!=='smrk'||pathDist(x,z)<.8)continue
      const [,fir,pine,stand]=floorSample(trees,x,z)
      if(fir<.65||pine>.1)continue
      const water=moisture(x,z),moss=mossCover(x,z,9,trees)
      assert.ok(moss>=0&&moss<=1)
      if(water>.7){wet++;wetMoss+=moss}
      if(water<.32){dry++;dryMoss+=moss}
      const weights=litterWeights(x,z,water,stand,0)
      weights.forEach((v,i)=>scores[i]+=v)
      hits++
    }
    assert.ok(hits>500&&dry>30&&wet>30)
    assert.ok(scores[0]>.02*hits&&scores[0]<scores[2]&&scores[2]<scores[1])
    assert.ok(wetMoss/wet>dryMoss/dry+.35)
  }
})
