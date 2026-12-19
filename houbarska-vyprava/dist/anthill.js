import * as T from './vendor/three.module.min.js'
import {antPath} from './insect-habitats.js'
import {colonyWorkers} from './ant-workers.js'
import {floorSample} from './litter-field.js'

const {sin,cos,hypot,sqrt,max,PI}=Math,TAU=2*PI
const V=(...v)=>new T.Vector3(...v),C=c=>new T.Color(c),up=V(0,1,0)
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)

export function anthill(root,base,scale,site,maps,tools){
 const {rand,range,pick,small,cyl,bridge,instance,batch,grid,mesh,mat,trees}=tools
 const stamp=new T.Object3D()
 function dist(x,z){
   const r=hypot(x+.045*z+14*sin(.02*z),z*1.14-15)
   // Keep the summit and the workers' approach. Small fans of loose soil
   // taper at different distances along the low apron.
   const fans=14*sin(.033*z-.018*x)+8*cos(.057*x+.043*z)+5*sin(.117*x-.08*z)
   return r+9*sin(.044*x+.02*z)*cos(.039*z)+fans*smooth(180,325,r)
 }
 function height(x,z,r=dist(x,z)){
   const g=max(0,1-(r/352)**1.89)
   const ridges=13*sin(.039*x+.021*z)+8*sin(z*.057-.015*x)+3.3*sin(.11*x+.072*z)+2*sin(z*.177)
   const grain=2.43*sin(x*.084+z*.027)*cos(z*.077)+3.6*cos(z*.031+x*.013)
   return base(x,z)+max(0,203*g**2.21+g*ridges+grain*smooth(0,.4,g))
 }
 // Match the dominant needle scan on the forest floor. Fade the last
 // shallow lip into the actual ground, including its moss and sun patches.
 const [,fir,pine]=floorSample(trees,site.x,site.z)
 const long=pine-.47*fir>.49
 const needles=maps.needles.clone()
 needles.colorSpace=T.SRGBColorSpace
 const soil=mat(0xceb08f,.92,{map:needles,normalMap:maps['needles-n'],vertexColors:true,transparent:true,alphaTest:.02})
 const shades=[]
 const surface=grid(104,104,(u,v)=>{
   const x=(u-.5)*800,z=(v-.5)*800,r=dist(x,z)
   const X=site.x+x*scale,Z=site.z+z*scale
   const c=.89+.21*sin(.053*x+.045*z+cos(.104*z))+.13*sin(x*.081-z*.051)+.1*sin(.241*x+.18*z)
   shades.push(c,c,c,1-smooth(202,342,r+10*sin(x*.098-z*.084)))
   const uv=long?[.484*X+.23,.52-.484*Z]:[.676*(.8*X+.6*Z),.676*(.6*X-.8*Z)]
   return [x,height(x,z,r)+.38,z,...uv]
 })
 surface.setAttribute('color',new T.Float32BufferAttribute(shades,4))
 const mound=mesh(root,surface,soil)
 mound.name='anthill'
 const twigs=[],chips=[]
 for(let i=0;i<11500;i++){
   // A few loose pieces extend past the footprint and rest on the terrain.
   const a=range(0,TAU),u=sqrt(rand())
   const drift=46*sin(5*a+site.phase)+29*cos(8*a)+19*sin(17*a)
   const r=326*u+(95+drift)*u**8+81*u**34,x=r*cos(a),z=r*sin(a)*.94
   const dir=rand()*TAU,len=range(10,26.8)*(i%20===0?2.36:1),rad=range(.41,.89)*(i%20===0?2.24:1)
   const dx=len*.5*cos(dir),dz=len*.5*sin(dir)
   const rim=smooth(245,381,r),off=range(.07,1.56)*(1-.68*rim)
   const v1=V(x-dx,height(x-dx,z-dz)+off,z-dz),v2=V(x+dx,height(x+dx,z+dz)+off+range(-.28,1.15)*(1-.74*rim),z+dz)
   bridge(stamp,v1,v2,rad);stamp.updateMatrix()
   const c=C(pick([0x473220,0x855338,0x58402c,0x3d2c20,0xa47749,0x77563c,0x77542d,0x67472c,0x493021,0x4e3019,0x9c7654,0x815e3e])).multiplyScalar(range(.52,1.15))
   c.multiplyScalar(1.11+.78*smooth(155,350,r))
   twigs.push([stamp.matrix.clone(),c])
   if(i%8===0)instance(chips,x,height(x,z)+.77,z,range(1.2,4.2),range(.32,1.24),range(.62,1.45),range(-.54,.8),a,rand()*.5,c.multiplyScalar(.61))
 }
 const sticks=batch(root,new T.CylinderGeometry(.48,1,1,5,1,false),mat(0xffffff,.91),twigs)
 // The first distant frame may have no visible twigs. Bound the full mound.
 sticks.computeBoundingSphere()
 const bark=batch(root,new T.IcosahedronGeometry(1,0),mat(0xffffff,.96),chips)

 const {workers,advance}=colonyWorkers(site),antN=workers.length
 const mats=[mat(0x211810,.47),mat(0x83371b,.52),mat(0x28180f,.58),mat(0xa07347,.79)]
 const pool=[],scales=[antN*3,antN*2,antN*22,antN],limiters=[0,0,0,0]
 for(let i=0;i<4;i++){
   const g=new T.InstancedMesh(i<2?small:cyl,mats[i],scales[i])
   g.name=['ants','thoraxes','legs','cargo'][i]
   g.instanceMatrix.setUsage(T.DynamicDrawUsage)
   g.frustumCulled=false;g.count=0;root.add(g);pool.push(g)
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
 function path({onTrail,bearing},along,side){
   if(onTrail){
     const p=antPath(site,along/site.length,side)
     return [(p.x-site.x)/scale,(p.z-site.z)/scale]
   }
   return [(cos(bearing)*along-sin(bearing)*side)/scale,(sin(bearing)*along+cos(bearing)*side)/scale]
 }
 function ground(x,z){
   const soil=base(x,z)+.94
   return x*x+z*z>400**2?soil:max(height(x,z)+2.5,soil)
 }
 const forward=V(),normal=V(),left=V(),sizeVector=V()
 return (t,dt,{distance,player})=>{
   sticks.count=Math.round(sticks.instanceMatrix.count*(1-smooth(1.48,4.35,distance)))
   bark.visible=distance<2.6
   limiters.fill(0)
   if(distance>=site.length+3){
     for(const g of pool)g.count=0
     return
   }
   advance(dt)
   for(const ag of workers){
     if(!ag.onTrail&&distance>2.65)continue
     const {along,side,size,wiggle}=ag
     const [x,z]=path(ag,along,side)
     const near=hypot(site.x+x*scale-player.x,site.z+z*scale-player.z)
     if(near>2.65)continue
     const look=ag.heading+.15*(1-smooth(0,.026,ag.speed))*sin(11*t+wiggle)
     const [x2,z2]=path(ag,along+.001*cos(look),side+.001*sin(look))
     const y=ground(x,z)
     forward.set(x2-x,ground(x2,z2)-y,z2-z).normalize()
     normal.set(ground(x-1,z)-ground(x+1,z),2,ground(x,z-1)-ground(x,z+1)).normalize()
     left.crossVectors(forward,normal).normalize();normal.crossVectors(left,forward).normalize()
     const s=size*smooth(0,.032,along)*(1-smooth(2,2.65,near))
     rot.makeBasis(forward,normal,left);rot.scale(sizeVector.setScalar(s));rot.setPosition(x,y,z)
     part(0,-2.61,1.84,0,1.98,1.32,1.32);part(1,.38,1.86,0,1.53,.81,.76);part(1,1.12,2.06,0,.91,.72,.81)
     part(0,2.81,2.01,0,1.19,1,1.07);part(0,-.96,2.1,0,.32,.55,.42)
     const phase=ag.stride
     if(near<1.53)for(const s of [-1,1]){
       for(let j=0;j<3;j++){
         const a=phase+j*PI+(s===1?PI:0),m=1-j,k=.45+1.52*m+.54*cos(a)
         stickPart(2,.38+.77*m,1.68,s*.32,k,2.6,s*1.89,.16)
         stickPart(2,k,2.6,s*1.89,k+.96*m+.46*cos(a),.33+.54*max(0,sin(a)),s*3.04,.125)
         stickPart(2,k+.96*m+.46*cos(a),.33+.54*max(0,sin(a)),s*3.04,k+1.91*m+.42*cos(a),.17+.54*max(0,sin(a)),s*3.82,.094)
       }
       stickPart(2,3.54,2.38,s*.43,4.4,3.27,s*1.51,.114)
       stickPart(2,4.4,3.27,s*1.51,6,2.61+.62*sin(t*8+s+wiggle),s*(2.08+.54*sin(t*13+wiggle+s)),.089)
     }
     if(ag.carry){
       const tilt=sin(wiggle),long=size>1.14,reach=long?1.7:1
       stickPart(3,3.8-2.7*tilt,2.4,-5.1*reach,3.8+4.5*tilt,3.6+sin(t*3+wiggle),
         (8.6+2.2*cos(wiggle))*reach,long?.64:.47)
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
