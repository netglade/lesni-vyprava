import * as T from './vendor/three.module.min.js'
import {antPath} from './insect-habitats.js'

const {sin,cos,hypot,sqrt,max,min,PI}=Math,TAU=2*PI
const V=(...v)=>new T.Vector3(...v),C=c=>new T.Color(c),up=V(0,1,0)
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)

// One circuit takes two units of progress. The two lanes meet in a
// semicircle at the foraging end. Only the nest hides a worker between trips.
export function workerPosition(site,progress,lane,wiggle){
  const turn=lane*PI/(2*site.length),offset=progress-1
  const angle=max(-1,min(1,offset/turn))*PI/2
  const u=1-max(Math.abs(offset),turn)+lane/site.length*cos(angle)
  return antPath(site,u,-lane*sin(angle)+.003*sin(43*u+wiggle))
}

export function anthill(root,base,scale,site,maps,tools){
 const {rand,range,pick,small,cyl,bridge,instance,batch,grid,mesh,mat}=tools
 const stamp=new T.Object3D()
 const dist=(x,z)=>hypot(x+.045*z+14*sin(.02*z),z*1.14-15)
 function height(x,z){
   const g=max(0,1-(dist(x,z)/346)**1.89)
   const ridges=13*sin(.039*x+.021*z)+8*sin(z*.057-.015*x)+3.3*sin(.11*x+.072*z)+2*sin(z*.177)
   return base(x,z)-14+217*g**1.95+g*ridges+2.43*sin(x*.084+z*.027)*cos(z*.077)+3.6*cos(z*.031+x*.013)
 }
 const needles=maps.needles.clone()
 needles.colorSpace=T.SRGBColorSpace
 const soil=mat(0xb29272,.92,{map:needles,normalMap:maps['needles-n'],side:T.DoubleSide,vertexColors:true})
 const mound=mesh(root,grid(104,104,(u,v)=>{
   const x=(u-.5)*760,z=(v-.5)*760
   const c=.76+.21*sin(.053*x+.045*z+cos(.104*z))+.13*sin(x*.081-z*.051)+.1*sin(.241*x+.18*z)
   return [x,height(x,z),z,x/420+.41,.62-z/420,C(0xffffff).multiplyScalar(c)]
 }),soil)
 mound.name='anthill'
 const twigs=[],chips=[]
 for(let i=0;i<11500;i++){
   const a=range(0,TAU),r=sqrt(rand())*371,x=r*cos(a),z=r*sin(a)*.94
   const dir=rand()*TAU,len=range(10,26.8)*(i%20===0?2.36:1),rad=range(.41,.89)*(i%20===0?2.24:1)
   const dx=len*.5*cos(dir),dz=len*.5*sin(dir)
   const off=range(.07,1.56)
   const v1=V(x-dx,height(x-dx,z-dz)+off,z-dz),v2=V(x+dx,height(x+dx,z+dz)+off+range(-.28,1.15),z+dz)
   bridge(stamp,v1,v2,rad);stamp.updateMatrix()
   const c=C(pick([0x473220,0x855338,0x58402c,0x3d2c20,0xa47749,0x77563c,0x77542d,0x67472c,0x493021,0x4e3019,0x9c7654,0x815e3e])).multiplyScalar(range(.52,1.15))
   twigs.push([stamp.matrix.clone(),c])
   if(i%8===0)instance(chips,x,height(x,z)+.77,z,range(1.2,4.2),range(.32,1.24),range(.62,1.45),range(-.54,.8),a,rand()*.5,c.multiplyScalar(.61))
 }
 const sticks=batch(root,new T.CylinderGeometry(.48,1,1,5,1,false),mat(0xffffff,.91),twigs)
 // The first distant frame may have no visible twigs. Bound the full mound.
 sticks.computeBoundingSphere()
 const bark=batch(root,new T.IcosahedronGeometry(1,0),mat(0xffffff,.96),chips)

 // Both directions use the same path. Workers with a needle always head
 // home. Stagger the initial positions to avoid empty stretches of trail.
 const moving=Math.ceil(site.length*39),antN=moving+36
 const pace=(.055+.004*sin(site.phase))/site.length
 const mats=[mat(0x211810,.47),mat(0x83371b,.52),mat(0x28180f,.58),mat(0xa07347,.79)]
 const pool=[],scales=[antN*3,antN*2,antN*22,antN],limiters=[0,0,0,0]
 for(let i=0;i<4;i++){
   const g=new T.InstancedMesh(i<2?small:cyl,mats[i],scales[i])
   g.name=['ants','thoraxes','legs','cargo'][i]
   g.instanceMatrix.setUsage(T.DynamicDrawUsage)
   g.frustumCulled=false;g.count=0;root.add(g);pool.push(g)
 }
 const agents=[]
 for(let i=0;i<antN;i++){
   const onTrail=i<moving,d=i%2===0?-1:1
   const lane=onTrail?range(.006,.013):range(0,TAU)
   const start=onTrail?2*(i+.22+.56*rand())/moving:rand()
   // Vary the stride around a common pace so a long watch doesn't slowly
   // pile workers on top of each other and open gaps in the column.
   const speed=onTrail?pace:range(.025,.069)
   agents.push({start,lane,d,speed,wiggle:range(0,TAU),size:range(.99,1.22),carry:rand()<.33,onTrail})
 }
 const local=new T.Object3D(),rot=new T.Matrix4(),q=new T.Matrix4(),v=V(),to=V(),aux=V()
 function set(id){
  local.updateMatrix();q.multiplyMatrices(rot,local.matrix)
  pool[id].setMatrixAt(limiters[id]++,q)
 }
 function part(id,x,y,z,l,h,w){
   local.position.set(x,y,z);local.scale.set(l,h,w);local.quaternion.identity();set(id)
 }
 function stickPart(id,a,b,c,x,y,z,r){
  v.set(a,b,c);to.set(x,y,z);aux.subVectors(to,v);local.position.copy(v).lerp(to,.5)
  local.scale.set(r,aux.length(),r);local.quaternion.setFromUnitVectors(up,aux.normalize());set(id)
 }
 function path({onTrail,lane,wiggle},u){
   if(onTrail){
     const p=workerPosition(site,u,lane,wiggle)
     return [(p.x-site.x)/scale,(p.z-site.z)/scale]
   }
   const a=lane+.18*sin(9*u+wiggle),r=15+u*270
   return [sin(a)*r,cos(a)*r*.9+9]
 }
 function ground(x,z){
   const soil=base(x,z)+.94
   return x*x+z*z>370**2?soil:max(height(x,z)+2.5,soil)
 }
 const forward=V(),normal=V(),left=V(),sizeVector=V()
 return (t,age,{distance,player})=>{
   sticks.count=Math.round(sticks.instanceMatrix.count*(1-smooth(1.48,4.35,distance)))
   bark.visible=distance<2.6
   limiters.fill(0)
   if(distance<site.length+3)for(const ag of agents){
     if(!ag.onTrail&&distance>2.65)continue
     const {d,size,speed,wiggle}=ag,freq=13.7+2.1*cos(4*wiggle)
     const stride=.00049*sin(3*t+wiggle)+(ag.onTrail?.005*sin(1.6*t+wiggle)/site.length:0)
     const u=(100+ag.start+t*speed*(ag.onTrail?1:d)+stride)%(ag.onTrail?2:1)
     const [x,z]=path(ag,u)
     const near=hypot(site.x+x*scale-player.x,site.z+z*scale-player.z)
     if(near>2.65)continue
     const [x2,z2]=path(ag,u+(ag.onTrail?.0004:.003*d))
     const y=ground(x,z)
     forward.set(x2-x,ground(x2,z2)-y,z2-z).normalize()
     normal.set(ground(x-1,z)-ground(x+1,z),2,ground(x,z-1)-ground(x,z+1)).normalize()
     left.crossVectors(forward,normal).normalize();normal.crossVectors(left,forward).normalize()
     const s=size*smooth(0,.01,min(u,(ag.onTrail?2:1)-u))*(1-smooth(2,2.65,near))
     rot.makeBasis(forward,normal,left);rot.scale(sizeVector.setScalar(s));rot.setPosition(x,y,z)
     part(0,-2.61,1.84,0,1.98,1.32,1.32);part(1,.38,1.86,0,1.53,.81,.76);part(1,1.12,2.06,0,.91,.72,.81)
     part(0,2.81,2.01,0,1.19,1,1.07);part(0,-.96,2.1,0,.32,.55,.42)
     const phase=freq*t+wiggle
     if(near<1.53)for(const s of [-1,1]){
       for(let j=0;j<3;j++){
         const a=phase+j*PI+(s===1?PI:0),m=1-j,k=.45+1.52*m+.54*cos(a)
         stickPart(2,.38+.77*m,1.68,s*.32,k,2.6,s*1.89,.16)
         stickPart(2,k,2.6,s*1.89,k+.96*m+.46*cos(a),.33+.54*max(0,sin(a)),s*3.04,.125)
         stickPart(2,k+.96*m+.46*cos(a),.33+.54*max(0,sin(a)),s*3.04,k+1.91*m+.42*cos(a),.17+.54*max(0,sin(a)),s*3.82,.094)
       }
       stickPart(2,3.54,2.38,s*.43,4.4,3.27,s*1.51,.114)
       stickPart(2,4.4,3.27,s*1.51,6,2.61+.62*sin(t*8+s),s*2.08,.089)
     }
     if(ag.carry&&(ag.onTrail?u>1:d<0)){
       const tilt=sin(wiggle),length=8.6+2.2*cos(wiggle)
       stickPart(3,3.8-2.7*tilt,2.4,-5.1,3.8+4.5*tilt,3.6+sin(t*3+wiggle),length,.47)
     }
   }
   pool.forEach((g,i)=>{
     g.count=limiters[i]
     if(!g.count)return
     g.instanceMatrix.clearUpdateRanges()
     g.instanceMatrix.addUpdateRange(0,16*g.count)
     g.instanceMatrix.needsUpdate=true
   })
 }
}
