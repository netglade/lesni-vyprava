import {area,clearing,cross,distance,glen,loopRadius,moisture,pathDist,placementScale,radius,random,sign,start,terrainSurface,trail} from './ecology.js'
import {footprints} from './groundcover.js'
import {Matrix4,Ray,Vector3} from './vendor/three.module.min.js'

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
export function insectHabitats(world,wood,cover,hosts=[]){
  const {seed,month,trees,rocks,finds}=world
  const rand=random(seed^0x61b51e),range=(a,b)=>a+(b-a)*rand()
  const sites=[],blocked=footprints(),roots=footprints(),ground=terrainSurface()
  for(const p of [...trees,...rocks])blocked.add(p.x,p.z,p.r)
  for(const t of trees)roots.add(t.x,t.z,t.r*2.35+.19)
  for(const p of finds)blocked.add(p.x,p.z,.12*placementScale(p))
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
  const alternatives=new Map()
  function colony(pickEnd,attempts=600){
    let best,cost=Infinity,tried=0
    const candidates=[]
    for(let i=0;i<attempts&&tried<14;i++){
      const end=pickEnd(),angle=rand()*tau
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
      candidates.push({nest,score})
      if(score<cost){best=nest;cost=score}
      tried++
    }
    if(best){sites.push(best);alternatives.set(best,candidates)}
    return best
  }
  const innerPath=()=>path(rand()<.61?0:1)
  colony(innerPath)
  if(!sites.length||rand()<.42)colony(()=>path(2))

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
  const swarmCount=warm?3:month===10?2:1,swarmRange=3.8
  const damp=p=>(glen(p.x,p.z)>.35||moisture(p.x,p.z)>.61)&&free(p.x,p.z,.78)
  scatter('midges',swarmCount,swarmRange,(i,n)=>{
    const z=range(-27,5)
    if(!n&&i<60)return {x:-39-.15*z-2*sin(.25*z)+range(-2,2),z}
    const x=range(-33,-7)
    return {x,z:cross(x)+range(-2,2)}
  },damp)
  visitors(true)
  // Keep the original population draws (including all butterfly positions
  // and phases) independent of searches for better views and longer runs.
  const fits=(p,site)=>inside(p)&&sites.every(q=>q===site||
    distance(p,q)>(site.kind===q.kind&&site.kind!=='bee'?site.range+q.range:5))
  function settleColony(site){
    const trailCount=Math.ceil(site.length*39)
    let best=Infinity,chosen=site
    for(const {nest,score} of alternatives.get(site)){
      if(!fits(nest,site))continue
      // Reward a clear view of the mound between the trunks from the trail.
      const {x,z,dx,dz,length}=nest
      let obscured=0
      for(let j=0;j<20;j++){
        const u=j/20,X=x+u*dx,Z=z+u*dz
        if(cover?.at(X,Z)||!free(X,Z,.38))obscured++
      }
      const cost=score+obscured*.06+.11*length
      if(cost<best){best=cost;chosen=nest}
    }
    Object.assign(site,chosen,{trailCount})
    // Continue through the centre to the opposite verge only where the
    // whole run is walkable. Space the same workers over the longer curve.
    for(let d=.96;d<=1.9;d+=.14){
      const length=site.length+d,factor=length/site.length
      const ext={...site,length,dx:site.dx*factor,dz:site.dz*factor}
      if(pathDist(ext.x+ext.dx,ext.z+ext.dz)<.84)continue
      let prev=ext,clear=true
      const steps=Math.ceil(length/.066)
      for(let j=1;j<=steps;j++){
        const p=antPath(ext,j/steps)
        if(!free(p.x,p.z,.34)||roots.near(p.x,p.z,.08)||
          Math.abs(ground(p.x,p.z)-ground(prev.x,prev.z))>.52*distance(prev,p)){clear=false;break}
        prev=p
      }
      if(clear){Object.assign(site,ext);break}
    }
  }
  for(const site of alternatives.keys())settleColony(site)
  const swarms=sites.filter(s=>s.kind==='midges')
  if(swarms.length>1&&!swarms.some(s=>pathDist(s.x,s.z)<.2)){
    for(const s of swarms.slice(1)){
      const p={x:s.x,z:cross(s.x)}
      if(fits(p,s)&&free(p.x,p.z,.78)&&moisture(p.x,p.z)>.61){s.z=p.z;break}
    }
  }
  const bees=sites.filter(s=>s.kind==='bee')
  // Reserve some foraging patches by the trail at the clearing's edge.
  let near=bees.filter(s=>pathDist(s.x,s.z)<1.9).length
  for(const s of bees){
    if(near>=bees.length/2||pathDist(s.x,s.z)<1.9)continue
    for(let j=0;j<100;j++){
      const z=range(-17,0),x=trail(z)+(rand()<.5?-1:1)*range(.84,1.88)
      if(clearing(x,z)<5.2||clearing(x,z)>=7.9||!free(x,z,.51)||!fits({x,z},s))continue
      s.x=x;s.z=z;near++;break
    }
  }
  for(const s of bees){
    s.flowers=[{x:s.x,z:s.z}]
    for(let i=0;i<120&&s.flowers.length<3;i++){
      const a=range(0,tau),r=range(1.02,1.93),x=s.x+r*cos(a),z=s.z+r*sin(a)
      if(pathDist(x,z)<.62||clearing(x,z)>8.2||!free(x,z,.23))continue
      if(s.flowers.every(p=>distance(p,{x,z})>=1&&distance(p,{x,z})<=2))s.flowers.push({x,z})
    }
    s.range=8
  }
  const beetles=sites.filter(s=>s.kind==='beetle')
  const logs=hosts.filter(h=>h.key==='timber'&&pathDist(h.x,h.z)<4&&h.s>.75)
    .sort((a,b)=>pathDist(a.x,a.z)-pathDist(b.x,b.z))
  for(const s of beetles.slice(-Math.round(beetles.length/5))){
    while(logs.length){
      const log=logs.shift()
      if(!fits(log,s)||area(log.x,log.z)==='okraj')continue
      const run=barkRun(log)
      if(run&&fits(run,s)){Object.assign(s,run);break}
    }
  }
  for(const s of beetles){
    s.range=Math.min(3.8,...beetles.filter(q=>q!==s).map(q=>.49*distance(s,q)))
    if(s.bark)continue
    // Find a clear transverse line, including on bends and the outer loop.
    let best=-1
    s.angle=s.phase;s.span=.27
    for(let j=0;j<18;j++){
      const angle=s.phase+j*PI/18,dx=cos(angle),dz=-sin(angle)
      for(let span=1.34;span>.35;span-=.12){
        const edge=Math.min(pathDist(s.x+dx*span,s.z+dz*span),pathDist(s.x-dx*span,s.z-dz*span))
        if(edge<=best)break
        let clear=true
        for(let i=-10;i<=10;i++)if(!free(s.x+dx*span*i/10,s.z+dz*span*i/10,.16)){clear=false;break}
        if(clear){best=edge;s.angle=angle;s.span=span;break}
      }
    }
  }
  // Keep the original sites in saved expeditions. Try the central paths
  // first, then their continuations south of the sign and east of the pine
  // stand. The outer loop offers room when those verges are occupied.
  function fartherPath(){
    if(rand()<.5){
      const z=range(29,38)
      return {x:trail(z),z}
    }
    const x=range(32,40)
    return {x,z:cross(x)}
  }
  const target=alternatives.size===2?3:2
  while(alternatives.size<target){
    const site=colony(innerPath)??colony(fartherPath)??colony(()=>path(2,rand()<.5),2400)
    if(!site)break
    settleColony(site)
  }
  // Append the new swarms last so existing insects keep their seeded sites.
  // Try the far edge of the clearing and the eastern path first. Leave
  // the western arc of the loop to the original birch and gully swarms.
  scatter('midges',2*swarmCount,swarmRange,(i,n)=>{
    if(n===swarmCount&&i<80){
      const z=range(-24,-10)
      return {x:trail(z)+range(-.95,.95),z}
    }
    if(n===swarmCount+1&&i<160){
      const x=range(16,48)
      return {x,z:cross(x)+range(-.95,.95)}
    }
    const a=range(-2.2,2.1),r=loopRadius(a)+range(-1.6,1.6)
    return {x:r*cos(a),z:r*sin(a)}
  },damp)
  return {sites}
}

// Trace the actual bark once at generation time. The scan is not a cylinder.
function barkRun({x,z,mat,geometry,s}){
  const axis=new Vector3(1,0,0).transformDirection(mat),angle=Math.atan2(-axis.z,axis.x)
  const frame=new Matrix4().makeRotationY(-angle).multiply(new Matrix4().makeTranslation(-x,0,-z)).multiply(mat)
  const {position}=geometry.attributes,indices=geometry.index.array
  const vertices=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(frame))
  const ray=new Ray(new Vector3(0,mat.elements[13]+2,0),new Vector3(0,-1,0)),hit=new Vector3()
  const step=s*.015,bark=new Array(97).fill(-Infinity)
  // Only triangles crossing the vertical section along the log can be hit.
  for(let i=0;i<indices.length;i+=3){
    const a=vertices[indices[i]],b=vertices[indices[i+1]],c=vertices[indices[i+2]]
    if(Math.min(a.z,b.z,c.z)>0||Math.max(a.z,b.z,c.z)<0)continue
    const lo=Math.max(0,48+Math.ceil(Math.min(a.x,b.x,c.x)/step))
    const hi=Math.min(96,48+Math.floor(Math.max(a.x,b.x,c.x)/step))
    for(let j=lo;j<=hi;j++){
      ray.origin.x=(j-48)*step
      if(ray.intersectTriangle(a,b,c,false,hit))bark[j]=Math.max(bark[j],hit.y)
    }
  }
  let start=0,first=0,last=0
  for(let i=0;i<bark.length;i++){
    if(!Number.isFinite(bark[i]))start=i+1
    else if(Math.abs(bark[i]-bark[i-1])>step)start=i
    if(i-start>last-first){first=start;last=i}
  }
  const span=(last-first)*step/2,d=((last+first)/2-48)*step
  if(span>.14)return {x:x+d*cos(angle),z:z-d*sin(angle),angle,span,bark:bark.slice(first,last+1)}
}
