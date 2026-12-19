import {area,clearing,cross,distance,glen,loopRadius,moisture,pathDist,radius,random,sign,start,terrainSurface,trail} from './ecology.js'
import {footprints} from './groundcover.js'

const {cos,sin,PI,hypot}=Math
const tau=2*PI

// Temporary occupancy map for picking an observable route through the
// existing undergrowth. The plant generators only report what grew.
export function insectCover(){
  const side=1200,cells=new Uint8Array(side*side)
  const cell=x=>Math.floor(10*x+side/2)
  return {
    plant(x,z,r){
      for(let j=cell(z-r);j<=cell(z+r);j++){
        if(j<0||j>=side)continue
        const from=Math.max(0,cell(x-r)),to=Math.min(side,cell(x+r)+1)
        if(from<to)cells.fill(1,j*side+from,j*side+to)
      }
    },
    at(x,z){return cells[cell(z)*side+cell(x)]}
  }
}

// u=0 is the nest entrance. This curve guides the workers only; it has
// no geometry and does not change the terrain, roots or vegetation.
export function antPath(nest,u,lane=0){
  const {x,z,dx,dz,bend,phase}=nest
  const side=lane+sin(PI*u)*(bend*sin(tau*u+phase)+.055*sin(7*PI*u+phase))
  return {x:x+dx*u-dz*side/nest.length,z:z+dz*u+dx*side/nest.length}
}

// Called after the trunks, rocks and dead wood have been laid out. Do not
// draw from the streams used for mushrooms, collisions or vegetation.
export function insectHabitats(world,wood,cover){
  const {seed,month,trees,rocks,finds}=world
  const rand=random(seed^0x61b51e),range=(a,b)=>a+(b-a)*rand()
  const sites=[],blocked=footprints(),roots=footprints(),ground=terrainSurface()
  for(const p of [...trees,...rocks])blocked.add(p.x,p.z,p.r)
  for(const t of trees)roots.add(t.x,t.z,t.r*2.35+.19)
  for(const p of finds)blocked.add(p.x,p.z,.12*p.scale)
  blocked.add(sign.x,sign.z,.7)
  const free=(x,z,r)=>!blocked.near(x,z,r)&&!wood?.near(x,z,r)
  const inside=p=>hypot(p.x,p.z)<radius-2&&distance(p,start)>3.8
  function spaced(p,kind,gap){
    return sites.every(q=>distance(p,q)>(kind===q.kind?gap:5))
  }
  function add(p,kind,range){
    sites.push({...p,kind,range,phase:rand()*tau})
  }
  // Start on a footpath, search to either side for a dry, gently sloping
  // patch next to a conifer. Keep enough room for the player all the way.
  function path(section,extra=false){
    if(section===0){
      const z=range(6.5,20.8)
      return {x:trail(z),z}
    }
    if(section===1){
      const x=extra?range(-35,-5):range(5,32)
      return {x,z:cross(x)}
    }
    if(section===2){
      const a=extra?range(-PI,0):range(0,PI),r=loopRadius(a)
      return {x:r*cos(a),z:r*sin(a)}
    }
    const z=range(-39,38)
    return {x:trail(z),z}
  }
  const conifers=trees.filter(t=>t.h>8&&(t.type==='borovice'||t.type==='smrk'))
  function colony(outer){
    let best,cost=Infinity,tried=0
    for(let i=0;i<600&&tried<14;i++){
      const end=path(outer?2:rand()<.61?0:1),angle=rand()*tau
      const length=range(3.1,5.25),dx=length*cos(angle),dz=length*sin(angle)
      const x=end.x-dx,z=end.z-dz
      if(pathDist(x,z)<2.05||moisture(x,z)>.62||clearing(x,z)<9||!free(x,z,.63))continue
      if(!conifers.some(t=>(t.x-x)**2+(t.z-z)**2<2.1**2))continue
      const nest={x,z,dx,dz,length,bend:range(.12,.29),phase:rand()*tau,kind:'nest',range:16}
      if(!inside(nest)||distance(start,end)<4||!spaced(nest,'nest',2*nest.range))continue
      const steps=Math.ceil(length/.067)
      const points=Array.from({length:steps+1},(_,j)=>antPath(nest,j/steps))
      if(points.some(p=>!free(p.x,p.z,.34)||roots.near(p.x,p.z,.08)))continue
      if(points.some(({x,z},j)=>{
        const prev=points[j-1]
        return prev&&Math.abs(ground(x,z)-ground(prev.x,prev.z))>.52*distance(prev,{x,z})
      }))continue
      // Prefer bare needles and gaps between grasses. A short hidden
      // section is fine; a long stretch under the same fern is not.
      let penalty=0,hidden=0
      for(const p of points){
        hidden=cover?.at(p.x,p.z)?hidden+1:0
        penalty+=hidden+Math.max(0,moisture(p.x,p.z)-.39)*2
      }
      const score=penalty/points.length
      if(score<cost){best=nest;cost=score}
      tried++
    }
    if(best)sites.push(best)
  }
  colony(false)
  if(!sites.length||rand()<.42)colony(true)

  // Prefer openings over the deep shade under a group of adult crowns.
  function opening(p){
    let cover=0
    for(const t of trees){
      const d=(t.x-p.x)**2+(t.z-p.z)**2
      if(d<16&&t.h>9)cover+=(1-d/16)*Math.min(t.r*4,1)
    }
    return cover<.96
  }
  function scatter(kind,count,reach,candidate,suitable,minGap=2*reach){
    const placed=sites.filter(s=>s.kind===kind).length
    for(let i=0,n=placed;i<(placed?520:260)&&n<count;i++){
      const p=candidate(i,n)
      const gap=Math.max(2*reach-i/90,minGap)
      if(!inside(p)||!spaced(p,kind,gap)||!suitable(p))continue
      add(p,kind,reach);n++
    }
  }
  const warm=month<=9
  function visitors(extra){
    const factor=extra?2:1
    if(month<11){
      scatter('butterfly',factor*(warm?4:1),6,(i,n)=>path(n===0&&i<70?0:1+Math.floor(rand()*3),extra),
        p=>free(p.x,p.z,1.29)&&opening(p)&&moisture(p.x,p.z)<.75)
      scatter('bee',factor*(warm?2:1),4,()=>{
        const a=rand()*tau,d=extra?range(4,8.8):range(2,8)
        return {x:d*cos(a),z:d*sin(a)-8}
      },p=>clearing(p.x,p.z)<7.9&&pathDist(p.x,p.z)>.65&&free(p.x,p.z,.51),extra?5:8)
    }
    scatter('beetle',factor*(warm?5:3),2.4,i=>{
      const p=path(i%4,extra)
      p.x+=range(-.25,.25);p.z+=range(-.18,.18)
      return p
    },p=>pathDist(p.x,p.z)<.28&&area(p.x,p.z)!=='okraj'&&free(p.x,p.z,.44))
  }
  // Finish the original seeded layout before adding more visitors. The
  // extra sites also use the other halves of the cross path and outer loop.
  visitors(false)
  scatter('midges',warm?3:month===10?2:1,3.8,(i,n)=>{
    const z=range(-27,5)
    if(!n&&i<60)return {x:-39-.15*z-2*sin(.25*z)+range(-2,2),z}
    const x=range(-33,-7)
    return {x,z:cross(x)+range(-2,2)}
  },p=>(glen(p.x,p.z)>.35||moisture(p.x,p.z)>.61)&&free(p.x,p.z,.78))
  visitors(true)
  // Four flowers share a small clearing. Where two are closer than eight
  // metres, keep their display ranges disjoint for the shared bee model.
  const bees=sites.filter(s=>s.kind==='bee')
  for(const a of bees)for(const b of bees)if(a!==b){
    a.range=Math.min(a.range,distance(a,b)*.49)
  }
  return {sites}
}
