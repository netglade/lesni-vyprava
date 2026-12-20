import * as T from './vendor/three.module.min.js'
import {random} from './ecology.js'

const {cos,sin,min,max,abs,hypot,floor,PI}=Math
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)

// The shadow and colour passes must bend the same branch. The spine is
// specified by three knots. Each lateral shoot is rooted at one station
// (node), in the plane normal to the chord. Positions are never eye-relative.
export const sprigVertex=`
  attribute vec4 sprigRoot,sprigAxis,sprigMid,sprigTint;
  attribute float node;
  mat3 frame(){
    vec3 v=normalize(sprigAxis.xyz);
    vec3 s=normalize(vec3(-v.z,0.,v.x)),u=cross(s,v);
    return mat3(v,u*sprigMid.z+s*sprigMid.w,s*sprigMid.z-u*sprigMid.w);
  }
  vec3 sprigPosition(mat3 basis){
    vec3 side=normalize(vec3(-basis[0].z,0.,basis[0].x));
    vec3 bend=vec3(0.,sprigMid.x,0.)+side*sprigMid.y;
    vec3 stem=sprigRoot.xyz+node*sprigAxis.xyz+(1.-abs(2.*node-1.))*bend;
    return stem+basis*(position*vec3(sprigAxis.w,sprigTint.w,sprigTint.w));
  }
`

// A shared botanical model per stand and growth habit. Coordinates are
// relative to the branch attachment, not to the start of the tree.
export function sprigModel(kind,pine,variant){
  const rnd=random(7071+variant*1261+(pine?7888:0))
  const pos=[],norm=[],uv=[],node=[],tone=[],flex=[]
  const faces=[],middle=[],far=[]
  const sapling=kind==='young'&&!pine
  // The rib and every shoot rooted along it share the same small changes
  // of direction left by successive years of growth.
  const sway=.011*sin(variant*1.83+.8),lift=.009+.005*cos(variant*2.7)
  function vertex(t,p,n,u,v,k,wind){
    const arc=sapling?sin(PI*t):0
    pos.push(p.x,p.y+lift*arc*(1.-2.9*t),p.z+sway*arc*sin(8*t))
    norm.push(n.x,n.y,n.z);uv.push(u,v)
    node.push(t);tone.push(k,k,k);flex.push(wind)
    return node.length-1
  }
  const quad=(a,b,c,d,out=faces)=>out.push(a,b,d,b,c,d)
  const tip=kind==='tip',young=kind==='young',outer=kind==='outer'
  const full=kind==='lower'||kind==='pendant'
  const pendant=kind==='pendant'
  // On fine spruce shoots the last half of the woody rib tapers to a
  // point beneath the needles. One straight fan follows the same chord.
  const fine=!pine&&(tip||kind==='upper')
  // A solid taper keeps the silhouette intact when sighting down a branch.
  function rib(){
    if(sapling){
      // A rounded collar, then a sturdy but tapered twig. Sample the wood
      // more often near the trunk where its outline changes fastest.
      const rings=[[0,.022],[.056,.0163],[.164,.0125],[.34,.0106],[.5,.0084],[.743,.0056],[1,.0021]]
      const sides=6
      for(const [t,r] of rings){
        for(let j=0;j<=sides;j++){
          const a=j*2*PI/sides+.21*t+.43*variant,n=vec(0,cos(a),sin(a))
          const rim=n.clone().multiplyScalar(r*(1+.064*sin(3*a+17*t)))
          const b=vertex(t,rim,n,-2-.16*j/sides-.117*variant,t,1.08+.14*t,t)
          if(t&&j)quad(b-sides-2,b-sides-1,b,b-1)
        }
      }
      return
    }
    for(let i=0;i<3;i++){
      if(fine&&i===2){
        const end=vertex(1,vec(),vec(1,0,0),-1,1,1.02,1)
        faces.push(end-3,end-2,end,end-2,end-1,end,end-1,end-3,end)
        break
      }
      const t=i*.5,r=(pine?.0105:.0085)*(1-.83*t)
      for(let j=0;j<3;j++){
        const a=j*2*PI/3,n=vec(0,cos(a),sin(a))
        const b=vertex(t,n.clone().multiplyScalar(r),n,-1,t,.79+.23*t,t)
        if(i){const c=j===2?b-2:b+1;quad(b-3,c-3,c,b)}
      }
    }
  }
  // Sweep individual, slightly twisted fans from a central axis. Each
  // sector is only one side of a twig, with its own needle pattern.
  function shoot(t,delta,radius,steps=1,arms=3,leader=false,end=1,out=faces){
    const axis=delta.clone().normalize(),across=vec(0,0,1).cross(axis).normalize()
    const up=axis.clone().cross(across),phase=6.28*rnd()
    const bend=(rnd()-.55)*.32*delta.length(),twist=(rnd()-.47)*1.24
    const light=(.70+.57*rnd())*(.85+.22*t)
    const wind=t+delta.length()*.94
    for(let j=0;j<arms;j++){
      const tile=(pine?8:0)+floor(8*rnd())
      const angle=phase+(j+.135*rnd())*2*PI/arms
      const spread=radius*(.84+.392*rnd())
      for(let k=0;k<=steps;k++){
        const f=k/steps,a=angle+f*twist
        // A terminal shoot follows the second chord right to the end of
        // the wood. A straight extrusion here would expose a bare spike.
        const knot=leader?t+(end-t)*f:t
        const local=delta.clone().multiplyScalar(f)
        if(leader)local.x-=knot-t
        else local.addScaledVector(across,bend*f*(1-f)*4)
        const n=across.clone().multiplyScalar(cos(a)).addScaledVector(up,sin(a))
        const edge=local.clone().addScaledVector(n,spread*(sapling?.66+.39*sin(f*2.28):.92+.20*f))
        const inner=n.clone().multiplyScalar(.42).addScaledVector(axis,.70).normalize()
        const u=(tile%4+.014+.972*f)*.25,v=(3-floor(tile/4)+.036)*.25
        const sway=t+(wind-t)*f
        const id=vertex(knot,local,inner,u,v,light*(.67+.34*f),sway)
        vertex(knot,edge,n,u,v+.236,light*(.95+.32*f),sway+.05)
        if(k)quad(id-2,id,id+1,id-1,out)
        // The middle model reuses both ends of each fan, skipping the
        // centre bend and the slender wood hidden inside the needles.
        if(k===steps&&out===faces){
          const start=id-2*steps
          quad(start,id,id+1,start+1,middle)
        }
      }
    }
  }
  if(sapling){
    rib()
    // Close to the stem: short shaded ramification. Outwards: paired
    // side shoots and a lighter, more upright terminal bud.
    const count=9+variant%3
    for(let i=0;i<count;i++){
      const t=.035+(i+.75*rnd())*.793/count
      const side=i%2?-1:1,profile=.65+.35*sin(t*3.86)
      const reach=(.193+.178*rnd())*profile
      const span=(.176+.196*rnd())*profile*side
      const rise=(rnd()-.46)*.26+.034*t-.032
      shoot(t,vec(reach,rise,span),(.065+.028*rnd())*profile,2)
    }
    shoot(.09,vec(.51,0,0),.054,2,3,true,.60)
    shoot(.5,vec(.556,.052,0),.099,2,4,true)
  }else if(tip&&pine){
    shoot(0,vec(1,0,0),.397,2,4,true)
  }else if(tip||pendant){
    rib()
    const n=pendant?6:3
    for(let i=0;i<n;i++){
      const t=.03+(i+.41*rnd())*.66/n
      const l=.305+.34*rnd()-.115*t
      shoot(t,vec(l,(rnd()-.5)*.19,(i%2?-1:1)*(.084+.205*rnd())),.103,pendant?2:1)
    }
    shoot(.5,vec(.55,0,0),.092,fine?1:2,3,true)
  }else{
    rib()
    const count=pine?(outer?5:young?5:8):(outer?6:full?13:8)
    for(let i=0;i<count;i++){
      // Pine buds break in small whorls near last year's growth tips.
      const t=pine?(i<3?.231:i<6?.505:.725)+.182*rnd():.045+(i+.83*rnd())*.79/count
      const side=i%2?-1:1,k=1.1-.53*t
      if(pine){
        const rot=i*2.39+.65*rnd(),spread=(.285+.267*rnd())*k
        const lift=.155+.16*rnd()+sin(rot)*spread*.64
        shoot(t,vec((.146+.33*rnd())*k,lift,cos(rot)*spread),(.162+.065*rnd())*k,full?2:1)
      }else{
        const droop=rnd()<.19
        const span=side*(droop?.145+.193*rnd():.212+.25*rnd())*k
        const fall=droop?(-.076-.16*rnd())*k:-.008+(.196*rnd()-.092)*k
        const l=(droop?.157+.216*rnd():.206+.292*rnd())*k
        shoot(t,vec(l,fall,span),(.077+.038*rnd())*k,full?2:1)
      }
    }
    shoot(.5,vec(.567,0,0),pine?.18:.10,fine?1:2,3,true)
  }
  // At distance, represent the whole sprig with one three-sided tuft.
  // Keep the attachment, orientation, tint and wind of each instance.
  const radius=tip||pendant?.32:pine?.52:.43
  shoot(0,vec(1.07,0,0),radius,1,3,true,1,far)
  const g=new T.InstancedBufferGeometry()
  for(const [name,array,size] of [['position',pos,3],['normal',norm,3],['uv',uv,2],
      ['tone',tone,3],['node',node,1],['flex',flex,1]]){
    g.setAttribute(name,new T.Float32BufferAttribute(array,size))
  }
  g.setIndex(faces.concat(middle,far))
  g.setDrawRange(0,faces.length)
  g.userData.sprigDetail={near:faces.length,middle:middle.length,far:far.length,offset:variant*.5}
  return g
}

// All three models share one instance buffer per growth habit and stand.
export class Sprigs {
  constructor(pine){this.pine=pine;this.groups=new Map()}
  add(kind,p,a,len,rise,w,bow,roll,c,twist=0,wind=0){
    let g=this.groups.get(kind)
    if(!g){
      const variant=floor(7*abs(sin(p.x*7.7+p.z*1.6+a)))
      g={data:[],bounds:new T.Box3(),variant}
      this.groups.set(kind,g)
    }
    const dx=cos(a)*len,dz=sin(a)*len,span=hypot(len,rise)
    const scale=max(.60*span,min(1.27*span,w*2.09))
    const variation=sin(p.x*19.31+p.z*38.71+p.y*7.01+a*18.62)
    const rollAngle=kind==='tip'||kind==='pendant'?roll:roll*(this.pine?.71:.41)+(this.pine?.33:.208)*variation
    g.data.push(p.x,p.y,p.z,wind, dx,rise,dz,span, bow,twist*len*.15,cos(rollAngle),sin(rollAngle), c[0]*(1+.07*variation),c[1],c[2]*(1-.08*variation),scale*(1+.16*variation))
    // An analytic envelope includes every bent axis and all radial tips.
    const r=1.27*max(span,scale)+abs(bow)+abs(twist*len*.15)
    g.bounds.expandByPoint(vec(p.x+min(0,dx)-r,p.y+min(0,rise)-r,p.z+min(0,dz)-r))
    g.bounds.expandByPoint(vec(p.x+max(0,dx)+r,p.y+max(0,rise)+r,p.z+max(0,dz)+r))
  }
  flush(material,scene,groves){
    for(const [kind,{data,variant,bounds}] of this.groups){
      const g=sprigModel(kind,this.pine,variant)
      const buffer=new T.InstancedInterleavedBuffer(new Float32Array(data),16)
      for(const [j,key] of ['sprigRoot','sprigAxis','sprigMid','sprigTint'].entries()){
        g.setAttribute(key,new T.InterleavedBufferAttribute(buffer,4,j*4))
      }
      g.instanceCount=buffer.count
      g.boundingBox=bounds;g.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
      const mesh=new T.Mesh(g,material)
      mesh.matrixAutoUpdate=false
      scene.add(mesh);groves.push(mesh)
    }
    this.groups.clear()
  }
}
