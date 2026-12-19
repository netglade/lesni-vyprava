import * as T from './vendor/three.module.min.js'
import {random} from './ecology.js'
import {anthill} from './anthill.js'

const V=(...v)=>new T.Vector3(...v),C=c=>new T.Color(c)
const {PI,sin,cos,min,max,sqrt,pow,exp,hypot,atan2,abs}=Math,TAU=2*PI
const limit=(x,a=0,b=1)=>max(a,min(x,b))
const smooth=(a,b,x)=>{const u=limit((x-a)/(b-a));return u*u*(3-2*u)}

// A new curve is fixed at take-off. A close pass aims beside the walker
// once, so turning or walking away never drags the bee along afterwards.
function foragingFlight(from,to,side,pass){
  const across=to.clone().sub(from)
  const normal=V(-across.z,0,across.x).normalize().multiplyScalar(side)
  function point(u,h,bend){
    const p=from.clone().lerp(to,u).addScaledVector(normal,bend)
    p.y+=h
    return p
  }
  const route=new T.CatmullRomCurve3([
    from,point(.035,.098,.035),point(.17,.18,.1),
    pass??point(.53,.26,.15),point(.82,.155,-.035),
    point(.963,.09,-.043),point(.993,.045,-.009),to
  ])
  return {route,duration:1.55+route.getLength()*.94}
}

// Geometry uses millimetres. Materials and the small primitive buffers are
// shared for the lifetime of a single forest.
export function insectModels(maps,seed,trees){
  const rand=random(seed^0x2cab414)
  const range=(a,b)=>a+(b-a)*rand(),pick=a=>a[Math.floor(rand()*a.length)]
  const wingMap=maps.babocka.clone()
  wingMap.colorSpace=T.SRGBColorSpace
  function group(parent,x=0,y=0,z=0){const f=new T.Group();f.position.set(x,y,z);parent.add(f);return f}
  const mat=(color,roughness=.76,props={})=>new T.MeshStandardMaterial({color,roughness,...props})
  function mesh(p,geo,m,x=0,y=0,z=0){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.receiveShadow=true;p.add(o);return o}
  const ball=new T.SphereGeometry(1,16,10),small=new T.SphereGeometry(1,8,5),cyl=new T.CylinderGeometry(.76,1,1,6)
  function egg(p,m,x,y,z,a,b,c,detail=true){const o=mesh(p,detail?ball:small,m,x,y,z);o.scale.set(a,b,c);return o}
  const up=V(0,1,0)
  function bridge(o,a,b,r){const d=b.clone().sub(a);o.position.copy(a).lerp(b,.5);o.scale.set(r,d.length(),r);o.quaternion.setFromUnitVectors(up,d.normalize());return o}
  function stick(p,m,a,b,r){return bridge(mesh(p,cyl,m),a,b,r)}
  function curve(p,m,points,r,n=10){
   const path=new T.CatmullRomCurve3(points.map(x=>V(...x)))
   return mesh(p,new T.TubeGeometry(path,n,r,6,false),m)
  }
  function geometry(pos,idx,uv,colors){
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   if(colors)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   if(idx)geo.setIndex(idx)
   geo.computeVertexNormals();return geo
  }
  function grid(nx,ny,fn){
   const pos=[],idx=[],uv=[],colors=[]
   for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=i/nx,v=j/ny,k=j*(nx+1)+i,[x,y,z,s=u,t=v,c]=fn(u,v,i,j)
    pos.push(x,y,z);uv.push(s,t);if(c)colors.push(c.r,c.g,c.b)
    if(i&&j)idx.push(k-nx-2,k-1,k,k-nx-2,k,k-nx-1)
   }
   return geometry(pos,idx,uv,colors.length?colors:null)
  }
  // A soft contact shadow, also usable when testing geometry without a DOM.
  const pixels=new Uint8Array(64*64*4)
  for(let i=0;i<4096;i++){
   const r=hypot(i%64-31.5,Math.floor(i/64)-31.5)/32
   pixels.set([255,255,255,Math.round(255*(1-limit(r))**1.25)],4*i)
  }
  const ao=new T.DataTexture(pixels,64,64)
  ao.magFilter=T.LinearFilter;ao.needsUpdate=true
  function shadow(p,w,l,alpha=.72){const s=mesh(p,new T.PlaneGeometry(w,l),new T.MeshBasicMaterial({color:0x100900,transparent:true,map:ao,opacity:alpha,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),0,.05,0);s.rotation.x=-PI/2;return s}
  function batch(p,geo,material,states){
   const o=new T.InstancedMesh(geo,material,states.length)
   states.forEach(([m,c],i)=>{o.setMatrixAt(i,m);if(c)o.setColorAt(i,c)})
   o.castShadow=false;o.receiveShadow=true;p.add(o);return o
  }
  const stamp=new T.Object3D()
  function instance(a,x,y,z,l,h,w,rx,ry,rz,c){
   stamp.position.set(x,y,z);stamp.scale.set(l,h,w);stamp.rotation.set(rx,ry,rz,'YXZ');stamp.updateMatrix();a.push([stamp.matrix.clone(),c])
  }
  const grassMat=mat(0xffffff,.82,{side:T.DoubleSide,vertexColors:true})
  function wisps(p,build,m=grassMat){
   const pos=[],col=[],ix=[]
   const push=(base,mid,end,side,c,d=.7,variant=1)=>{
    const k=pos.length/3
    for(const [a,sz,light] of [[base,1,d],[mid,.7,1],[end,.035,variant]]){
      for(const s of [-1,1]){pos.push(a.x+side.x*sz*s,a.y+side.y*sz*s,a.z+side.z*sz*s);col.push(c.r*light,c.g*light,c.b*light)}
    }
    ix.push(k,k+1,k+3,k+3,k+2,k,k+2,k+3,k+5,k+5,k+4,k+2)
   }
   build(push);if(pos.length)return mesh(p,geometry(pos,ix,null,col),m)
  }
  function blossom(p){
   const plant=group(p)
   curve(plant,mat(0x557729),[[4,-113,-9],[6,-67,1],[-1,-28,0],[0,-3,0]],.82,24)
   const petals=[],grains=[],florets=[]
   for(let i=0;i<128;i++){
     const a=i*2.39996,u=sqrt(i/128),r=u*10,x=r*cos(a),z=r*sin(a),h=1.4-2.3*u*u+.48*sin(17*a)
     const shade=C(pick([0x994985,0xd077a2,0x8c4171,0xb9789e,0xb2678d,0x753964])).multiplyScalar(range(.62,1.24))
     const rise=range(2,3.8),wide=range(.5,1.6)+u*1.5
     instance(florets,x,h+rise*.12,z,.48,rise*1.65,.48,.45*u,-a+PI/2,0,shade)
     for(let j=0;j<4;j++){
       const q=a+PI*j*.5,dx=cos(q),dz=sin(q),sz=range(.74,1.47)*(.76+u*u*1.32)
       instance(petals,x+dx*.53+wide*cos(a),h+rise,z+dz*.53+wide*sin(a),sz,.14,.48,range(-.45,.45),-q,range(.4,1.18),shade.clone().multiplyScalar(range(.83,1.45)))
     }
     for(let j=0;j<3;j++){
      const dx=x+cos(a)*wide+range(-.7,.7),dz=z+sin(a)*wide+range(-.7,.7)
      const ty=h+rise+range(1.12,2.33);instance(florets,dx,ty-.86,dz,.047,1.66,.047,0,0,0,C(0xf4ccd4));instance(grains,dx,ty,dz,.118,.24,.13,range(-.8,.8),a,0,C(pick([0xffdbac,0xf2bd80,0xe7a1bb,0xffdbbd])))
     }
   }
   batch(plant,small,mat(0xffffff,.71),petals)
   batch(plant,small,mat(0xffffff,.6),grains)
   batch(plant,cyl,mat(0xffffff),florets)
   egg(plant,mat(0x653747),0,-1.2,0,10.05,4.2,10.05)
   wisps(plant,put=>{
     for(let i=0;i<115;i++){
      const a=2.39996*i,r=range(4.5,9),x=cos(a),z=sin(a)
      put(V(x*2,-6,z*2),V(x*r,-5+rand()*2,z*r),V(x*(r+3),range(-3,-.4),z*(r+3)),V(-z,0,x).multiplyScalar(1.16),C(pick([0x616d2a,0x723448,0x765040,0x54632a])))
     }
   })
   return plant
  }
  const dark=mat(0x191510,.61),brown=mat(0x2d1f15,.77),horn=mat(0x181311,.37),eyeMat=mat(0x110e0c,.23,{envMapIntensity:1.55})
  function fuzz(p,x,y,z,rx,ry,rz,count,len,color,f=.012){
   const m=mat(0xffffff,.93,{vertexColors:true,side:T.DoubleSide})
   wisps(p,put=>{
    for(let i=0;i<count*.12;i++){
      const a=range(0,TAU),u=range(-1,1),v=sqrt(1-u*u),h=v*cos(a),k=v*sin(a)
      const n=V(u/rx,h/ry,k/rz).normalize(),side=V(rand()-.5,rand()-.5,rand()-.5).cross(n).normalize()
      const c=color(u,h,k).multiplyScalar(range(.52,1.32)*(rand()<.025?2:1))
      const pt=V(x+rx*u,y+ry*h,z+rz*k),l=len*range(.47,1.22)
      const dir=n.clone().multiplyScalar(l).add(V(-l*.58,l*range(-.16,.19),l*range(-.15,.15)))
      const end=pt.clone().add(dir).addScaledVector(side,range(-.26,.26)*l)
      const mid=pt.clone().addScaledVector(dir,.58).add(V(.08*l,.1*l,0))
      put(pt.addScaledVector(n,-len*.24),mid,end,side.multiplyScalar(f*range(1.7,3.8)),c,.32,1.26)
    }
   },m)
  }
  function limb(p,m,points,radii){
   const g=group(p)
   for(let j=1;j<points.length;j++){
    const a=V(...points[j-1]),b=V(...points[j])
    stick(g,m,a,b,radii[j-1]);if(j<points.length-1)egg(g,m,...points[j],radii[j-1],radii[j-1],radii[j-1],false)
   }
   return g
  }
  function butterfly(root,base,scale){
   const route=new T.CatmullRomCurve3([
    [0,0,0],[-.13,.37,-.014],[-.39,.66,-.08],[-.52,.83,.09],
    [-.73,1.08,-.06],[-.56,1.18,.21],[-.37,1.04,.59],[-.235,1.15,.85],
    [.022,1.17,1.164],[.25,1.10,1.026],[.51,1.22,.72],[.72,1.26,.43],
    [.84,1.06,.02],[.64,.8,-.275],[.29,.70,-.31],[.083,.35,-.18],[0,0,0]
   ].map(a=>V(...a)),false,'catmullrom',.45)
   const butterfly=group(root),body=group(butterfly,0,4.4,0)
   const wings=[],feet=[],feel=[]
   const upper=mat(0xffffff,.46,{map:wingMap,alphaTest:.49,alphaToCoverage:true,side:T.FrontSide})
   upper.defines.WING_SCALES=1
   upper.shadowSide=T.DoubleSide
   const lower=mat(0x695340,.94,{map:wingMap,alphaTest:.51,side:T.BackSide})
   lower.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    float tone=dot(diffuseColor.rgb,vec3(.23,.66,.11));
    diffuseColor.rgb=vec3(.024,.014,.009)+tone*vec3(.72,.6,.51);`)}
   for(const s of [-1,1]){
    const pivot=group(body,.2,.77,s*.72);wings.push(pivot)
    for(const fore of [true,false]){
     const wing=grid(21,22,(i,t)=>{
      const u=s>0?i:1-i
      const seam=.47-.079*t+.063*sin(t*PI)
      const v=fore?seam+(1-seam)*u:seam*u
      let trim=.023+.031*smooth(.65,.94,v)+.016*smooth(.62,.85,1-v)
      if(v>.77)trim+=.22*(v-.77)
      const vv=trim+(.5-trim)*t
      const x=(v-.52)*41.6
      const z=vv*62-.84
      const y=.5*sin(t*PI)+.9*t*t*sin(PI*v*2.7+.23)+.057*sin(t*39+v*12)+(fore?.05:0)
      return [x,y,z*s,.5+s*vv,v]
     })
     mesh(pivot,wing,upper)
     mesh(pivot,wing,lower,0,-.013,0)
    }
    const antenna=group(body,5.25,.84,s*.63);feel.push(antenna)
    curve(antenna,brown,[[0,0,0],[4,1.5,s*1.3],[9.2,2.4,s*3.48],[12.15,2.42,s*4.29]],.089)
    const tip=egg(antenna,brown,12.2,2.42,s*4.29,.84,.215,.225);tip.rotation.y=-s*.27
    egg(antenna,mat(0xc9a66c),12.78,2.42,s*4.45,.32,.151,.165)
    egg(body,eyeMat,5.32,.68,s*.97,1.08,1.12,.85)
    for(let j=0;j<3;j++){
     const h=3-j*2.3,l=j===0?2.8:4.22,q=j===2?-1:1
     const leg=limb(body,brown,[[h,-.5,s*.66],[h+q*2.2,-.54,s*2.28],[h+q*3.26,-l+.18,s*3.6],[h+q*4.97,-l,s*4.23]],[.218,.135,.078])
     feet.push(leg)
    }
   }
   egg(body,brown,-5.27,-.32,0,6.17,1.45,1.45)
   egg(body,brown,1,.05,0,3.98,2.13,2.18)
   egg(body,brown,5.08,.46,0,1.68,1.64,1.56)
   const coat=()=>C(pick([0x6a4830,0x443425,0x4c3a2b,0x9d7953,0x231e14]))
   fuzz(body,.82,.16,0,3.85,2.14,2.14,5900,.87,coat,.032)
   fuzz(body,-5.42,-.22,0,5.95,1.41,1.39,2750,.53,coat,.03)
   fuzz(body,5.16,.58,0,1.55,1.58,1.58,1400,.42,coat,.027)
   const shade=shadow(root,23,12,.73)
   return (t,age,state)=>{
    const u=limit(age/7.9),q=TAU*u,h=sin(PI*u),lift=smooth(0,.026,min(u,1-u))
    const at=route.getPoint(u),dir=route.getTangent(u)
    const low=state.low
    const side=low?.71:1
    const x=(at.x+.021*h*sin(q*8))*side/scale
    const z=(at.z+.014*h*sin(q*9))*(low?.677:1)/scale
    const alt=max(0,at.y*(low?.515:1)+h*(.022*sin(q*12)+.012*sin(q*7))+lift*.003*sin(t*39))/scale
    butterfly.position.set(x,base(x,z)+alt+1,z)
    const yaw=atan2(-dir.z,dir.x),roll=.38*cos(yaw)+.21*cos(4*q)+.07*sin(12*q)
    butterfly.rotation.set(roll*lift,-.71*(1-lift)+yaw*lift,lift*(.35*dir.y+.08*sin(4*q)),'YXZ')
    const rest=.17+.07*cos(1.61*t)+1.08*pow((1-cos(t*1.08))*.5,5)
    const flight=.44+.98*sin(t*39+sin(7*t)*.72)*(.83+.17*sin(8*t))
    wings.forEach((g,i)=>{g.rotation.x=(i===0?1:-1)*((1-lift)*rest+lift*flight+.031*sin(4*t+i))})
    feel.forEach((g,i)=>{g.rotation.y=.048*sin(2*t+i*3);g.rotation.z=.041*cos(t*3+i)})
    feet.forEach((g,i)=>g.rotation.z=lift*(.42+.32*cos(i)))
    shade.position.set(x,base(x,z)+.48,z);shade.material.opacity=.74*(1-smooth(0,.08,h));shade.rotation.z=butterfly.rotation.y
   }
  }
  function shellSurface(color,r,metal){
   const m=mat(color,r,{metalness:metal,envMapIntensity:1.65})
   m.defines.BEETLE_SHELL=1
   m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 shellPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n shellPoint=position;')
    s.fragmentShader='varying vec3 shellPoint;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    vec3 p=floor(shellPoint*3.1);
    float grain=fract(sin(dot(p,vec3(19.39,87.3,24.5)))*45867.);
    roughnessFactor=clamp(roughnessFactor+(grain-.5)*.084,.18,.81);`)
   }
   return m
  }
  function beetle(root,base,scale){
   const animal=group(root),body=group(animal,0,3.37,0)
   const ebony=shellSurface(0x10111a,.205,.28),steel=shellSurface(0x11151e,.225,.36),edge=mat(0x171731,.28,{metalness:.58}),joint=mat(0x16131e,.325,{metalness:.37})
   const oval=(x,y,z,a,b,c,m)=>egg(body,m,x,y,z,a,b,c)
   const shield=grid(62,90,(u,v)=>{
     const a=PI*(v-.5)*1.1
     const x=-10.64+u*12.98,shape=pow(max(.00001,1-((u-.674)/.674)**2),.49)
     const f=abs(a),ridge=sin(f*36.7+.23*sin(u*3.8))
     const gutter=pow(.5+.5*ridge,3)*(.039+.04*pow(cos(u*62),6))+.14*exp(-f*f*3800)+.009*rand()
     const q=shape*(1-.09*pow(u,7)),h=q*3.74-gutter
     return [x,-.27+cos(a)*h-1.11*(1-u)**5,sin(a)*(q*4.95-gutter)]
   })
   steel.side=T.DoubleSide;mesh(body,shield,steel)
   oval(-3.85,-.54,0,6.53,2.48,4.32,ebony)
   const thor=grid(47,54,(u,v)=>{
     const x=1.81+u*5.45,a=(v-.5)*PI*1.07
     const radius=pow(max(.001,1-pow(abs(2*u-1),3.7)),.245)
     const notch=.006*sin(88*u+.9*cos(a*25))*sin(37*a+cos(57*u))-.023*pow(rand(),8)
     return [x,cos(a)*(3.07*radius+notch)-.1-.79*u,sin(a)*(4.32*radius*(1-.18*u)+notch)]
   })
   ebony.side=T.DoubleSide;mesh(body,thor,ebony)
   oval(4.37,-.69,0,2.8,2.09,3.48,ebony)
   oval(7.27,-1.22,0,2.44,1.58,2.74,ebony).rotation.z=-.41
   const face=grid(40,38,(u,v)=>{
     const a=(v-.5)*PI*.98,lip=smooth(.56,.98,u)
     const mask=1-.29*pow(u,3)+.052*sin(u*7.9)
     return [6.22+u*4.29-.32*pow(abs(a)/1.57,3)-.19*exp(-a*a*9),-1.11-1.23*u+cos(a)*(1.79-.99*lip)+.36*lip**5-.048*pow(rand(),8),sin(a)*2.92*mask]
   })
   mesh(body,face,ebony)
   curve(body,edge,[[10.19,-1.86,-1.92],[10.49,-1.41,-1.1],[10.35,-1.24,0],[10.49,-1.41,1.1],[10.19,-1.86,1.92]],.099,20)
   curve(body,edge,[[2.1,-.28,-4.17],[1.97,1.8,-3.14],[1.87,2.85,0],[1.97,1.8,3.14],[2.1,-.28,4.17]],.091,28)
   for(let s of [-1,1]) {
     curve(body,edge,[[2.29,-.19,s*4.13],[4.29,-.51,s*4.08],[6.76,-.83,s*3.23]],.09)
     oval(9.6,-2.14,s*.86,.64,.48,.54,joint)
   }
   const feel=[],legs=[]
   for(const s of [-1,1]){
    curve(body,edge,[[-10.38,-.95,s*.79],[-8,-.52,s*3.35],[-4,-.33,s*4.74],[.1,-.28,s*4.63],[2.22,-.32,s*4.18]],.118)
    oval(7.83,-.64,s*2.56,.76,.53,.36,eyeMat)
    const antenna=group(body,8.52,-1.39,s*2.05);feel.push(antenna)
    limb(antenna,joint,[[0,0,0],[1.26,.08,s*.53],[1.89,-.06,s*1.29],[2.65,.32,s*2.08]],[.19,.13,.12])
    for(let j=0;j<3;j++)egg(antenna,ebony,2.51+j*.22,.25+j*.09,s*(1.97+.16*j),.21,.38,.53,false).rotation.y=-s*.5
    for(let j=0;j<3;j++){
      const bits=Array.from({length:6},()=>mesh(animal,cyl,joint)),spur=[]
      const hull=grid(18,30,(u,v)=>{
        const a=v*TAU,w=.54+.42*sin(PI*pow(u,.63))-.31*u+.07*cos(u*9)
        return [cos(a)*w,u-.5,sin(a)*w]
      })
      bits[0].geometry=hull;bits[1].geometry=hull
      const fuzzlets=[]
      for(let k=0;k<4;k++)fuzzlets.push(mesh(animal,cyl,joint))
      const elbow=egg(animal,joint,0,0,0,.37,.31,.32,false),toe=egg(animal,ebony,0,0,0,.31,.29,.32,false)
      for(let k=0;k<6;k++)spur.push(mesh(animal,new T.CylinderGeometry(.025,1,1,6),joint))
      legs.push({bits,spur,s,j,fuzzlets,elbow,toe})
    }
   }
   const shade=shadow(animal,25,14,.94);shade.position.y=.35
   return (t,age,{walk,site})=>{
    const {span,bark,phase}=site
    const a=walk*(bark?.072:.148)/span+.31*sin(phase)+(phase<PI?0:PI)
    const width=bark?.004:.059
    // A rounded triangle wave gives a steady crossing and slow turns in the duff.
    const k=.995,gain=span/Math.asin(k),u=k*sin(a)
    const x=gain*Math.asin(u)/scale,z=width*cos(a)/scale
    const heading=atan2(width*sin(a),gain*k*cos(a)/sqrt(1-u*u))
    const stop=smooth(0,.15,age)*(1-smooth(.39,.8,age)),beat=walk*24.6
    // Follow the slope under all six feet, including the banks of the trail.
    const dx=cos(heading)*6,dz=-sin(heading)*6
    const pitch=atan2(base(x+dx,z+dz)-base(x-dx,z-dz),12)
    const roll=atan2(base(x+dz,z-dx)-base(x-dz,z+dx),12)
    animal.position.set(x,base(x,z)+.6,z)
    animal.rotation.set(roll,heading,pitch,'YZX')
    body.position.y=3.37+.077*sin(beat*2)-.35*stop;body.rotation.x=.047*cos(beat)
    for(const {bits,spur,s,j,fuzzlets,elbow,toe} of legs){
     const q=beat+(j+(s<0?1:0))*PI,m=1-j,base=4.8-j*4.14
     const sweep=1.08*cos(q)*(1-stop),up=max(0,sin(q))*(1-stop)
     const hip=V(base,2.09-.28*stop,s*2.12),knee=V(base+m*2.28+.47*sweep,3.42+.48*up-.34*stop,s*(4.88-.48*stop))
     const foot=V(base+3.18*m+sweep,.54+up*.9,s*(6.13+(.75*j)-.9*stop))
     const ankle=V(foot.x+m*.9+.27,.22+.89*up,foot.z+s*.9)
     const tip=V(ankle.x+1.12*m+.64,.18+.85*up,ankle.z+s*.94)
     bridge(bits[0],hip,knee,.79);bridge(bits[1],foot,knee,j===0?.73:.58);bridge(bits[2],foot,ankle,.223);bridge(bits[3],ankle,tip,.146);elbow.position.copy(knee);toe.position.copy(foot)
     bridge(bits[4],tip,tip.clone().add(V(.37,-.12,s*.24)),.092);bridge(bits[5],tip,tip.clone().add(V(-.1,-.12,s*.37)),.086)
     for(let k=0;k<6;k++){
      const a=foot.clone().lerp(knee,.09+k*.115)
      bridge(spur[k],a,a.clone().add(V(m*.43,-.29,s*(j===0?1.26:.9)*(1-k*.052))),.19)
     }
     for(let k=0;k<fuzzlets.length;k++){
       const a=foot.clone().lerp(knee,.04+k*.047)
       bridge(fuzzlets[k],a,a.clone().add(V(.6*sin(3.4*k),-.31-.14*sin(2*k),s*(.65+.21*cos(4.62*k)))),.032)
     }
    }
    feel.forEach((g,i)=>{g.rotation.y=(i===0?-1:1)*(.3*sin(t*5+i)-.83*stop);g.rotation.z=.2*sin(t*6+i)})
    return animal
   }
  }
  function bee(root,base,scale,site){
    const flower=blossom(root)
    const green=mat(0x69832f)
    curve(flower,green,[[4,-111,-9],[3,-196,3],[-13,-284,0],[0,-405,0]],.96,32)
    for(let n=0;n<6;n++){
     const a=n*2.39,y=-145-n*38
     const blade=mesh(flower,grid(6,16,(u,v)=>{
       const w=sin(v*PI)*8*(u-.5)*2
       return [v*69,32*sin(v*1.6)+3*abs(w)*.21,w]
     }),mat(n%2?0x496328:0x738b39,.85,{side:T.DoubleSide}),-10,y,0)
     blade.rotation.y=a
    }

   // At a few metres the flower head is only a handful of pixels across.
   // Keep its colour and silhouette without drawing individual pollen grains.
   const bud=group(root)
   egg(bud,mat(0xac608a),0,1.8,0,13,5.6,13,false)
   stick(bud,green,V(0,-401,0),V(0,-2,0),1.2)
   const blooms=site.flowers.map(({x,z},i)=>{
     const plant=new T.LOD()
     plant.addLevel(i?flower.clone():flower,0)
     plant.addLevel(i?bud.clone():bud,2.4,.08)
     root.add(plant)
     const X=(x-site.x)/scale,Z=(z-site.z)/scale
     plant.position.set(X,base(X,Z),Z)
     plant.rotation.y=site.phase+i*2.39
     return plant.position.clone().multiplyScalar(scale)
   })
   const insect=group(root),body=group(insect),honey=mat(0xbc8021,.86),black=mat(0x151210,.89),tip=mat(0xcabda6,.92)
   const wingpairs=[],feet=[],feel=[]
   egg(body,black,.55,.18,0,3.55,3.63,3.71)
   egg(body,black,-4.75,.12,0,4.76,3.33,3.44).rotation.z=.18
   egg(body,tip,-8.04,-.35,0,1.63,2.18,2.26)
   const gold=()=>C(pick([0xcf9429,0xc19532,0xc59432,0xecbd55,0xd29930,0x966317]))
   const coal=()=>C(pick([0x211c16,0x121312,0x161310,0x302a1e,0x0f0d0a]))
   const cream=()=>C(pick([0xe5dfcf,0xfff0cc,0xe0d4be,0xbfb8a7]))
   fuzz(body,.56,.14,0,3.59,3.68,3.67,29000,1.15,(u,h,k)=>u>.21+.088*k+.057*sin(k*12)+.14*(rand()-.5)&&u<.73+.16*(rand()-.5)&&h>-.39?gold():coal(),.036)
   fuzz(body,-4.73,.11,0,4.82,3.38,3.49,27300,.9,(u,h,k)=>u<-.56+.12*h+.024*sin(k*10)+.14*(rand()-.5)?cream():u>-.13+.046*k+.085*(rand()-.5)&&u<.29+.03*sin(h*10)+.105*(rand()-.5)&&h>-.6?gold():coal(),.032)
   const head=group(body,4.59,-.76,0)
   egg(head,black,.26,.13,0,2.1,2.82,2.71).rotation.z=.25
   fuzz(head,.24,.14,0,2.2,2.81,2.64,7500,.48,coal,.023)
   const tongue=curve(head,horn,[[1.42,-1.89,0],[1.73,-2.62,0],[1.95,-3.12,0],[2.28,-4.3,0]],.155)
   const pollen=mat(0xe0a12a,.88),vein=mat(0x554132,.47,{side:T.DoubleSide,transparent:true,opacity:.66})
   for(const s of [-1,1]){
    const eye=egg(head,eyeMat,1.25,.25,1.98*s,1.08,1.76,.86)
    eye.rotation.z=-.2;eye.rotation.y=-s*.32
    const k=group(head,1.98,.49,.66*s);feel.push(k)
    limb(k,dark,[[0,0,0],[1.66,1.04,s*.47],[3.3,.51,s*1.03],[4.3,-.17,s*1.34]],[.154,.131,.118])
    egg(head,horn,1.21,-1.93,s*.59,.78,.85,.66)
    for(let j=0;j<3;j++){
      const origin=group(body,2.78-j*2.35,-1.36,s*(1.68+j*.33)),m=1-j
      const points=[[0,0,0],[m*1.13,-1.45,s*1.51],[m*2.12-.32,-3.62,s*2.13],[m*2.96+.34,-4.45,s*2.34],[m*3.48+1,-4.6,s*2.51]]
      limb(origin,dark,points,[.49,.355+.085*j,.223,.139])
      if(j===2){
       const shin=egg(origin,horn,-1.78,-2.38,s*1.8,.66,1.5,.51);shin.rotation.z=-.55
       egg(origin,pollen,-1.75,-2.4,s*2.2,.72,1.15,.42).rotation.z=-.51
       for(let q=0;q<5;q++)egg(origin,pollen,-1.95+range(-.55,.55),range(-3.2,-1.76),s*2.54,.11,.087,.13,false)
      }
      feet.push({origin,s,j})
    }
    const flap=group(body,.2,2.7,s*2.06);wingpairs.push(flap)
    for(const rear of [false,true]){
     const wing=group(flap);wing.rotation.y=s*(rear?.115:.42)
     const len=rear?8.15:11.25,width=rear?1.13:1.75
     function point(u,v){
      const w=pow(max(.0001,sin(u*PI)),.48)*(.44+.92*u)
      return [-len*u,.18*u+.19*sin(PI*u)+.19*(v-.5)**2,s*(u*.81+(2*v-1)*width*w)]
     }
     const film=mat(0x9c7d62,.22,{side:T.DoubleSide,transparent:true,opacity:.3,depthWrite:false,envMapIntensity:2.9})
     const sheet=mesh(wing,grid(20,9,point),film);sheet.renderOrder=3
     for(const v of [0,.16,.56,1]){
       curve(wing,vein,Array.from({length:13},(_,i)=>point(i/12,v)),v===0?.054:.026,20)
     }
     for(const a of [.43,.66,.79]){
      curve(wing,vein,[point(a,0),point(a-.07,.42),point(a+.06,.84),point(a+.11,1)],.021,8)
     }
    }
   }
   const silhouette=group(insect),detail=new T.LOD()
   egg(silhouette,black,-1.3,0,0,8.7,4.2,4.1,false)
   egg(silhouette,honey,1.5,0,0,1.82,4.45,4.32,false)
   egg(silhouette,honey,-5,0,0,1.54,3.98,3.85,false)
   egg(silhouette,tip,-8.4,0,0,1.82,2.52,2.6,false)
   detail.addLevel(body,0);detail.addLevel(silhouette,3.15,.08);insect.add(detail)
   const pos=blooms[0].clone(),dir=V()
   let index=0,flight,age=0,rest=1.6+.94*cos(site.phase),yaw=.41,passes=0,wasFar=true
   function launch(player){
     const from=blooms[index]
     index=(index+1)%blooms.length
     const to=blooms[index],side=sin(site.phase+passes*2.4)<0?-1:1
     const x=player.x-site.x,z=player.z-site.z
     let pass
     if(hypot(x-from.x,z-from.z)<1.9&&passes%3===0){
       const bearing=player.yaw??0
       const X=x+.54*side*cos(bearing)+.38*sin(bearing)
       const Z=z+.54*side*sin(bearing)-.38*cos(bearing)
       pass=V(X,base(X/scale,Z/scale)*scale+.51,Z)
     }
     flight=foragingFlight(from,to,side,pass)
     passes++;age=0
   }
   return (t,_,state)=>{
     const {player,dt}=state
     if(!flight&&dt){
       rest-=dt
       const d=hypot(player.x-site.x-pos.x,player.z-site.z-pos.z)
       if(rest<=0||d<1.38&&wasFar)launch(player)
       wasFar=d>=1.38
     }
     let air=0,bank=0,pitch=-.45
     if(flight){
       age+=dt
       const {route,duration}=flight,u=limit(age/duration)
       air=smooth(0,.13,age)*smooth(0,.2,duration-age)
       // Slow before landing, hover just above the corolla, then settle.
       const f=u<.8?.94*smooth(0,.8,u):.94+.06*smooth(.8,1,u)
       route.getPointAt(f,pos)
       route.getTangentAt(f,dir)
       const turn=atan2(-dir.z,dir.x)-yaw
       const delta=atan2(sin(turn),cos(turn))
       yaw+=delta*(1-exp(-dt*13))
       bank=limit(-delta*.55,-.34,.34)*air
       pitch+=air*(.42+.18*dir.y+.08*sin(11*t))
       if(u>=1){flight=null;rest=2.3+1.24*sin(t*1.72)}
     }
     state.air=air
     insect.position.copy(pos).multiplyScalar(1/scale)
     insect.position.x+=-2.7+air*(2.1*sin(t*12)+1.2*sin(7*t))
     insect.position.y+=9.54+.21*sin(t*3.8)+air*(1.9*sin(10*t)+.8*cos(17*t))
     insect.position.z+=2.15+1.48*sin(t*.72)+air*1.8*cos(13*t)
     insect.rotation.set(bank+.046*sin(6*t),yaw+.13*sin(t*.71),pitch+.052*sin(3.8*t),'YXZ')
     head.rotation.z=-.19*(1-air)+.09*sin(3.6*t);head.rotation.y=.17*sin(2*t)
     tongue.scale.y=1-air*.73
     feet.forEach(({origin,s,j})=>{
       origin.rotation.z=(.39-j*.068)+(.11+.18*sin(5*t+j+s))*(1-air)+air*(-.72+.1*j)
       origin.rotation.x=-s*(.12+air*.12+.09*sin(t*3+j))
     })
     wingpairs.forEach((g,i)=>{
      const s=i===0?-1:1
      g.rotation.order='XYZ'
      const stroke=t*119+.51*sin(t*9)
      g.rotation.y=s*(.05*sin(t*3.1)+air*(1.11+.18*cos(stroke)))
      g.rotation.x=-s*((1-air)*(.13+.14*sin(2.5*t)+.08*sin(4*t))+air*(.23+.82*sin(stroke)))
      g.rotation.z=-.048+.025*cos(t*3.2)
     })
     feel.forEach((g,i)=>{g.rotation.z=-.49+.16*sin(4*t+i);g.rotation.y=.23*cos(3*t+i)})
     return insect
   }
  }

  // A swarm fits in two draws even when it scatters around the walker.
  function midges(root){
   const count=20,body=new T.InstancedMesh(small,dark,count*2)
   const wing=new T.InstancedMesh(small,mat(0xffdf8f,.42,{transparent:true,opacity:.77,emissive:0xffe6ae,emissiveIntensity:1.52}),count*2)
   wing.material.defines.MIDGE_WING=1
   const fly=new T.Object3D(),piece=new T.Object3D(),matrix=new T.Matrix4()
   for(const m of [body,wing]){
     m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(m)
   }
   function set(m,i,x,y,z,l,h,w,a=0){
     piece.position.set(x,y,z);piece.rotation.y=a;piece.scale.set(l,h,w);piece.updateMatrix()
     m.setMatrixAt(i,matrix.multiplyMatrices(fly.matrix,piece.matrix))
   }
   fly.scale.setScalar(1.4)
   return (t,age,{across})=>{
     const burst=smooth(0,.43,age)*(1-smooth(.84,3.2,age))
     for(let i=0;i<count;i++){
       const a=2.4*i,v=t*(.75+i*.021)+a,r=59+i*1.4+burst*98
       fly.position.set(r*cos(a)+32*cos(3*v)+27*sin(2*v)+11*sin(v*9),r*.62*sin(a)+31*cos(4.1*v)+9*sin(11*v),62*sin(v+i)+14*cos(3.3*v))
       const scatter=burst*(300+92*sin(i*3.7))*(i%2?1:-1)
       fly.position.x+=scatter*across.x
       fly.position.z+=scatter*across.z
       fly.rotation.set(t*54.1+i,1.48*sin(v*3),.4*sin(v*9))
       fly.updateMatrix()
       set(body,2*i,0,0,0,1.37,.37,.38)
       set(body,2*i+1,1,0,0,.49,.46,.54)
       for(const s of [-1,1])set(wing,2*i+(s+1)/2,-.38,.48,s*.59,1.45,.086,.36,s*.52)
     }
     body.instanceMatrix.needsUpdate=wing.instanceMatrix.needsUpdate=true
   }
  }

  function nest(root,base,scale,site){
   return anthill(root,base,scale,site,maps,{rand,range,pick,small,cyl,bridge,instance,batch,grid,mesh,mat,trees})
  }
  return {butterfly,beetle,bee,midges,nest}
}
