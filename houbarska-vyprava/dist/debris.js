import {soilSampling} from './soil-sampling.js'
import * as T from './vendor/three.module.min.js'
import {random,terrainSurface,pathDist,moisture} from './ecology.js'
import {footRadius} from './mushrooms.js'
import {footprints} from './groundcover.js'
import {litterAtPoint,litterCells,cellSize} from './litter-field.js'
import {lighting,noise} from './light.js'

const {sin,cos,PI,floor,max,min}=Math,tau=2*PI
const wood=[0x554331,0x71503a,0x594431,0x694331,0x574438]
const needles=[0x7d733c,0x6a612f,0x81713f,0x5e572e,0x976633,0x67512a]
const bracts=[0x845230,0x856044,0x735036,0x7e5437,0x67472d]

// Keep the seed of each piece separate from the random walk across a cell.
// Neighbouring cells need only compare their plans, never their meshes.
function layouts(world){
  const blocks=footprints(),cells=litterCells(world.trees),plans=new Map()
  for(const t of world.trees)blocks.add(t.x,t.z,1.16*t.r+.014)
  for(const r of world.rocks)blocks.add(r.x,r.z,r.r+.009)
  for(const f of world.finds)blocks.add(f.x,f.z,f.id?footRadius(f)+.045:.21+.087*(f.scale??1))
  const overlaps=(p,q)=>(p.x-q.x)**2+(p.z-q.z)**2<(p.r+q.r)**2
  function plan(key){
    if(plans.has(key))return plans.get(key)
    const cell=cells.get(key),list=[]
    if(!cell)return list
    const ground=terrainSurface()
    const draw=random(world.seed^Math.imul(key,0x93a895d)^0xb7e6),load=[0,0,0]
    for(let i=0;i<cellSize*cellSize*5;i++){
      const x=cell.x+cellSize*draw(),z=cell.z+cellSize*draw(),a=tau*draw(),v=draw()
      const [broad,fir,pin]=litterAtPoint(cell.trees,x,z,load)
      const strength=max(fir,pin)
      if(draw()>(.12+.87*strength)*(.42+noise(x*1.73,z*1.73)))continue
      const pine=draw()*(fir+pin)<pin,kind=v<.29?0:v<.918?1:2
      // Only a bark chip can reach a patch with no conifer above it.
      if(strength<.005&&(kind!==1||broad<.005))continue
      const seed=world.seed^Math.imul(key,0x2d531)^Math.imul(i,0x41c64e6d)
      const u=random(seed)(),l=kind===0?.12+.25*u:kind===1?.027+.063*u:pine?.04+.02*u:.09+.04*u
      const room=kind===0?l+(pine?.046:.023):.76*l
      if(pathDist(x,z)<.68+1.38*room||blocks.near(x,z,room))continue
      // Fallen sprays lodge across the slope. The wettest ones settle
      // deeper into the litter and lose most of their remaining needles.
      const wet=moisture(x,z),axis=kind===0?Math.atan2(
        ground(x+.13,z)-ground(x-.13,z),ground(x,z-.13)-ground(x,z+.13)):a
      const angle=kind===0&&u>.34?axis+.39*Math.sin(a*2)+(a>PI?PI:0):a
      const p={kind,x,z,a:angle,pine,seed,l,r:l*.48,wet}
      if(!list.some(q=>overlaps(p,q)))list.push(p)
    }
    // Let each mature oak drop small groups, most of them close to its
    // trunk. A fall spanning two cells still originates at the same crown.
    if(world.month>=9)for(const source of cell.overstory){
      if(source.type!=='dub')continue
      const t=world.trees[source.index]
      if(t.h<8)continue
      const drop=random(world.seed^Math.imul(source.index+1,0x24bd93))
      for(let i=0;i<(12+70*t.r)*(world.month===9?.82:1);i++){
        const az=drop()*tau,r=t.r*1.52+.22+drop()**1.4*2.35
        const X=t.x+r*cos(az),Z=t.z+r*sin(az)
        for(let j=0,n=1+floor(3*drop()**2);j<n;j++){
          const x=X+.31*(drop()-.5),z=Z+.31*(drop()-.5),a=tau*drop(),seed=floor(drop()*4294967296)
          if(floor(x/cellSize)+256*floor(z/cellSize)!==key)continue
          if(pathDist(x,z)<.73||blocks.near(x,z,.039))continue
          const nut={kind:3,x,z,a,seed,r:.021}
          if(!list.some(q=>overlaps(nut,q)))list.push(nut)
        }
      }
    }
    // Keep only nearby plans, including the neighbours used for clearances.
    // A long hike must not retain an object for every chip in the forest.
    if(plans.size>=96)plans.delete(plans.keys().next().value)
    plans.set(key,list)
    return list
  }
  return key=>{
    const candidates=plan(key)
    if(!candidates.length)return candidates
    // Resolve shared margins in a fixed order even when walking backwards.
    const before=[plan(key-257),plan(key-256),plan(key-255),plan(key-1)]
    return candidates.filter(p=>!before.some(group=>group.some(q=>overlaps(p,q))))
  }
}

// Reuse staging buffers for the lifetime of the forest. Each uploaded tile
// owns only its occupied prefix. The alpha byte stores the height in mm.
function batch(shadow){
  let count=0,size=0
  const stride=shadow?1:4,capacity=shadow?2048:8192
  let pos=new Float32Array(3*capacity),tone=new Uint8Array(stride*capacity),idx=new Uint32Array(4*capacity)
  function grow(a){
    const b=new a.constructor(a.length*2)
    b.set(a)
    return b
  }
  function point(x,y,z,r,g,b,h){
    const k=count++,j=k*3
    if(j===pos.length){pos=grow(pos);tone=grow(tone)}
    pos[j]=x;pos[j+1]=y;pos[j+2]=z
    if(shadow)tone[k]=255*r
    else{
      tone[k*4]=min(255,r);tone[k*4+1]=min(255,g);tone[k*4+2]=min(255,b)
      tone[k*4+3]=min(255,max(0,Math.round(h*1000)))
    }
    return k
  }
  function tri(a,b,c){
    if(size+3>idx.length)idx=grow(idx)
    idx[size++]=a;idx[size++]=b;idx[size++]=c
  }
  function quad(a,b,c,d){tri(a,b,d);tri(b,c,d)}
  function mesh(mat){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(pos.slice(0,count*3),3))
    g.setAttribute('tint',new T.BufferAttribute(tone.slice(0,count*stride),stride,true))
    g.setIndex(new T.BufferAttribute(count<65535?new Uint16Array(idx.subarray(0,size)):idx.slice(0,size),1))
    g.computeBoundingSphere()
    const m=new T.Mesh(g,mat)
    m.matrixAutoUpdate=false
    count=size=0
    return m
  }
  return {point,tri,quad,mesh,get count(){return count}}
}

function build(items,body,shadow){
  const ground=terrainSurface(),{quad,tri}=body
  let rnd
  const pick=a=>a[floor(a.length*rnd())]
  function point(x,z,h,col,b){
    return body.point(x,ground(x,z)+h,z,(col>>16)*b,((col>>8)&255)*b,(col&255)*b,h)
  }
  function shadeRow(x,z,dx,dz,w,opacity,connect){
    for(let j=-1;j<=1;j++){
      const p=x-dz*w*j,q=z+dx*w*j
      const k=shadow.point(p,ground(p,q)+.00125,q,j===0?opacity:0)
      if(connect&&j>-1)shadow.quad(k-4,k-3,k,k-1)
    }
  }
  // Drop a feathered footprint onto the actual triangular heightfield.
  function shade(x,z,a,l,w,opacity){
    const dx=cos(a),dz=sin(a)
    for(let i=0;i<7;i++){
      const t=i/6,u=l*(t-.5),f=sin(PI*t)**.44
      for(let j=-2;j<=2;j++){
        const d=w*j*.5,p=x+dx*u-dz*d,q=z+dz*u+dx*d
        const k=shadow.point(p,ground(p,q)+.00115,q,opacity*f*(j===0?1:Math.abs(j)===1?.46:0))
        if(i&&j>-2)shadow.quad(k-6,k-5,k,k-1)
      }
    }
  }
  // A tapered nut and a slightly flared, scaly cup. Each section
  // follows the local slope. Reuse the soft footprint of the cones.
  function acorn(x,z,a){
    const dx=cos(a),dz=sin(a),r=.0092+.0036*rnd(),tilt=.12*(rnd()-.5)
    const shell=rnd()<.42?0xc3863c:0x9d6028,cup=rnd()<.5?0x735230:0x816542
    const rings=[[-2,.09],[-1.6,.15],[-1.51,.49],[-1.24,.86],[-.81,1.04],[-.63,1.08],
      [-.63,.93],[-.15,.96],[.58,.87],[1.08,.67],[1.41,.4],[1.56,.12],[1.69,0]]
    shade(x,z,a,r*4.85,r*1.72,.79)
    for(let i=0;i<rings.length;i++){
      const [u,w]=rings[i],base=body.count
      for(let j=0;j<=10;j++){
        const phi=tau*j/10,d=u*r,side=cos(phi)*r*w
        const h=r*(1.09+tilt*u+sin(phi)*w)
        const k=(.81+.24*sin(phi))*(i<6?.77+.36*rnd():.95+.06*cos(phi*7))
        point(x+dx*d-dz*side,z+dz*d+dx*side,h,i<6?cup:i>10?0xd4a45e:shell,k)
        if(i&&j){const n=base+j;quad(n-12,n-11,n,n-1)}
      }
    }
  }

  function cone(x,z,a,l,pine,wet=.45){
    const r=pine?l*(.3+.06*rnd()):l*(.143+.027*rnd())
    const dx=cos(a),dz=sin(a),hue=pick(bracts),roll=tau*rnd(),bend=r*(rnd()-.5)*.51
    function surface(t,p,radius,col,k){
      const u=(t-.47)*l,v=radius*cos(p)+bend*sin(t*PI)
      const height=r*(.947-.105*wet-.23*t)+radius*sin(p)
      return point(x+u*dx-v*dz,z+u*dz+v*dx,height,col,k*(.73+.26*sin(p)))
    }
    const profile=t=>r*max(0,sin(PI*t))**(pine?.58:.46)*(1.18-.53*t)
    shade(x,z,a,l*1.25,r*1.86,.75)
    // A shadowed spindle stays visible in the narrow gaps between scales.
    for(let i=0;i<=10;i++)for(let j=0;j<10;j++){
      const t=i/10,k=surface(t,j*tau/10,profile(t)*.77,0x432818,.83)
      if(i){const n=j===9?k-9:k+1;quad(k-10,n-10,n,k)}
    }
    // Successive scales spiral around the axis. The free edge is thin,
    // round and swept forward on spruce, with a raised shield on Scots pine.
    const count=pine?46:97
    for(let i=0;i<count;i++){
      const t=.023+.944*i/count,p=roll+2.399963*i+.09*rnd(),b=.84+.26*rnd()
      const width=(pine?.61:.475)*(.88+.21*rnd()),len=(pine?.235:.159)*(.9+.21*rnd())
      const flare=(pine?.13:.052)*rnd()
      for(let m=0;m<4;m++)for(let j=-1;j<=1;j++){
        const e=m/3,s=Math.abs(j),y=min(.998,max(.002,t+len*(e-.69-.14*s*e*e)))
        const v=p+j*width*(.49+.67*sin(e*2.35))+.025*rnd()
        const ridge=(1-s)*(pine&&m===2?.22:.052)
        const rad=profile(y)*(.68+.36*e+flare*e+ridge-.046*s)
        const k=surface(y,v,rad,hue,b*(.43+.75*e+.14*ridge-.075*s))
        if(m&&j>-1)quad(k-4,k-3,k,k-1)
      }
    }
    // A needle wedged under a projecting scale, one end still on the floor.
    for(let i=0,n=floor(1+4*rnd());i<n;i++){
      const t=.19+.56*rnd(),side=rnd()<.5?-1:1
      const u=(t-.47)*l,v=side*profile(t)*.85+bend*sin(t*PI)
      const len=pine?.029+.03*rnd():.013+.015*rnd(),angle=a+side*(.4+2.32*rnd())
      const X=x+dx*u-dz*v,Z=z+dz*u+dx*v,h=r*(.26+.54*rnd()),color=pick(needles)
      for(let j=0;j<=2;j++){
        const q=j/2,w=.00073*(1-.65*q),y=.0006+h*(1-q)**1.4
        const s=X+q*len*cos(angle),b=Z+q*len*sin(angle)
        const k=point(s-w*sin(angle),b+w*cos(angle),y,color,.87)
        point(s+w*sin(angle),b-w*cos(angle),y+.00022,color,1.16)
        if(j)quad(k-2,k-1,k+1,k)
      }
    }
  }
  function spray(x,z,a,l,pine,wet=.45){
    const hue=pick(wood),olive=pick(needles)
    function sprig(x,z,h,a,l,w,depth){
      const n=depth===0?8:depth===1?5:3,N=depth?4:6
      const curl=(rnd()-.5)*1.31,rise=l*(.027+.12*rnd())*(1.15-.61*wet),end=w*.54+rnd()**3*l*.137
      const stub=depth&&rnd()<.34,dry=rnd()<.18+.45*wet
      const forks=[]
      let prev,prevY,prevR
      for(let i=0;i<=n;i++){
        const t=i/n,b=a+t*curl+(rnd()-.5)*.19,dx=cos(b),dz=sin(b)
        const y=max(.00065,h*(1-t)+t*end+rise*sin(PI*t)*(.73+.32*rnd()))
        const r=w*(1-(stub?.39:.82)*t)*(.88+.21*rnd())
        if(i){x+=dx*l/n;z+=dz*l/n}
        if(depth<2)shadeRow(x,z,dx,dz,.003+r*2.3,.52/(1+y*36),i>0)
        const start=body.count
        for(let j=0;j<N;j++){
          const p=j*tau/N+.24,v=r*cos(p),u=i===0?(rnd()-.5)*w*1.42:0
          const k=point(x-v*dz+u*dx,z+v*dx+u*dz,y+r*sin(p),hue,.77+.28*sin(p)+.21*rnd())
          // A cap centre follows the first ring, so neighbouring rings
          // need not start exactly N vertices apart.
          if(i){const q=(j+1)%N;quad(prev+j,prev+q,start+q,k)}
        }
        if(!i||i===n){
          const k=point(x,z,y,0xb18a5a,.95)
          for(let j=0;j<N;j++)tri(k,start+j,start+(j+1)%N)
        }
        const fromY=prevY,fromR=prevR
        prev=start;prevY=y;prevR=r
        if(!i)continue
        if(depth<2&&!stub&&i<n&&rnd()<(depth?.36:.69)){
          const side=(i%2?1:-1)*(rnd()<.15?-1:1)
          forks.push([x,z,y,b+side*(.42+.73*rnd()),l*(.2+.33*rnd())*(1-.46*t),r*.62,depth+1])
        }
        if(stub||!depth||dry&&rnd()<.7)continue
        const cnt=floor((pine?2:5)*rnd())
        for(let j=0;j<cnt;j++){
          const c=b+(j%2?1:-1)*(.51+1.04*rnd()),back=rnd(),u=-l/n*back,len=pine?.022+.022*rnd():.008+.012*rnd()
          const px=x+u*dx,pz=z+u*dz,py=y+(fromY-y)*back+.68*(r+(fromR-r)*back)
          const hue=rnd()<.72?olive:pick(needles)
          const k=point(px-.00055*sin(c),pz+.00055*cos(c),py,hue,.74)
          point(px+.00055*sin(c),pz-.00055*cos(c),py+.00024,hue,.9)
          point(px+len*cos(c),pz+len*sin(c),max(.0008,py+len*(rnd()-.36)),hue,1.21)
          tri(k,k+1,k+2)
        }
      }
      for(const args of forks)sprig(...args)
    }
    sprig(x-.43*l*cos(a),z-.43*l*sin(a),.0025,a,l,.0027+l*.008,0)
  }
  function flake(x,z,a,l){
    const w=l*(.085+.18*rnd()),dx=cos(a),dz=sin(a),hue=pick(wood),phase=rnd()*tau
    shade(x,z,a,l*1.19,w*1.72,.52)
    const cut=[0,0,0,0,0,0,0].map(()=>l*(rnd()-.5)*.26)
    for(let i=0;i<=5;i++)for(let j=0;j<=6;j++){
      const t=i/5,v=j/3-1,d=w*(v*(.83+.28*rnd())+.23*sin(4*t+phase))
      const u=(t-.49)*l+cut[j]*(1-2*t),split=j===2||j===5
      const y=.00027+w*(.36*(1-v*v)+.14*sin(t*PI)-.12*v*v+(split?-.155:.08*rnd()))
      const k=point(x+dx*u-dz*d,z+dz*u+dx*d,y,hue,(split?.46:.87)+.28*rnd()+(i===5?.26:0))
      if(i&&j)quad(k-8,k-7,k,k-1)
    }
  }
  for(const {kind,x,z,a,pine,seed,l,wet} of items){
    rnd=random(seed)
    if(kind===3){acorn(x,z,a);continue}
    rnd() // length, already used for clearances
    if(kind===0)spray(x,z,a,l,pine,wet)
    else if(kind===1)flake(x,z,a,l)
    else cone(x,z,a,l,pine,wet)
  }
}

function material(uniforms,shadow){
  const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,transparent:shadow,depthWrite:!shadow,
    vertexShader:`
      ${uniforms.soilMap?soilSampling:''}
      attribute ${shadow?'float':'vec4'} tint;
      uniform vec2 debrisEye;
      varying vec3 wp,col;
      void main(){
        float fade=smoothstep(3.35,4.95,distance(position.xz,debrisEye));
        wp=position;
        ${uniforms.soilMap?'wp.y+=soilLift(wp.xz);':''}
        ${shadow?'col=vec3(tint*(1.-fade));':'col=tint.rgb;wp.y-=fade*(.008+.255*tint.a);'}
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:shadow?`
      varying vec3 col;
      void main(){gl_FragColor=vec4(.047,.031,.019,col.r);}
    `:lighting+`
      varying vec3 wp,col;
      void main(){
        vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
        float ao=texture2D(shade,wp.xz/144.+.5).r;
        vec3 base=col*(.76+.35*noise2(wp.xz*394.+wp.y*72.)+.14*noise2(wp.xz*112.));
        vec3 c=lambert(base,n,.78*sunAt(wp,n),.27+.66*sqrt(ao),.07);
        gl_FragColor=vec4(pow(max(vec3(0.),exposed(c,wp)),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`})
  mat.forceSinglePass=true
  return mat
}

// A short prefetch ring hides generation during a walk. Keep the centre
// fixed on the player's feet while the camera leans in during a harvest.
export function debrisStudy(kind,pine,seed,uniforms){
  const u=random(seed)(),l=kind===0?.12+.25*u:kind===1?.027+.063*u:pine?.04+.02*u:.09+.04*u
  const body=batch(false)
  build([{kind,x:0,z:0,a:.12,pine,seed,l}],body,batch(true))
  return body.mesh(material({...uniforms,debrisEye:{value:new T.Vector2()}},false))
}

export function debris(scene,world,uniforms){
  const layout=layouts(world),active=new Map(),pending=[]
  const eye=new T.Vector2(),params={...uniforms,debrisEye:{value:eye}}
  const body=batch(false),shadow=batch(true)
  const solid=material(params,false),soft=material(params,true)
  const show=5.65,prepare=6.9,keep=7.8
  let last=null
  function enter(key,visible){
    const plan=layout(key)
    let meshes=[]
    if(plan.length){
      build(plan,body,shadow)
      meshes=[body.mesh(solid),shadow.mesh(soft)]
      for(const m of meshes){m.visible=visible;scene.add(m)}
    }
    active.set(key,meshes)
  }
  function leave(key,meshes){
    for(const m of meshes){scene.remove(m);m.geometry.dispose()}
    active.delete(key)
  }
  return {
    move({x,z}){
      eye.set(x,z)
      if(!last||(x-last.x)**2+(z-last.z)**2>.24**2){
        last={x,z};pending.length=0
        const seen=new Set(),s=cellSize
        for(let i=floor((x-keep)/s);i<=floor((x+keep)/s);i++){
          for(let j=floor((z-keep)/s);j<=floor((z+keep)/s);j++){
            const dx=max(0,i*s-x,x-(i+1)*s),dz=max(0,j*s-z,z-(j+1)*s)
            const d=dx*dx+dz*dz,key=i+256*j
            if(d>keep*keep)continue
            seen.add(key)
            const meshes=active.get(key),showNow=d<=show*show
            if(meshes){for(const m of meshes)m.visible=showNow}
            else if(showNow)enter(key,true)
            else if(d<=prepare*prepare)pending.push({key,d})
          }
        }
        for(const [key,meshes] of active)if(!seen.has(key))leave(key,meshes)
        pending.sort((a,b)=>b.d-a.d)
      }
      if(pending.length)enter(pending.pop().key,false)
    },
    dispose(){
      for(const [key,meshes] of active)leave(key,meshes)
      pending.length=0
      solid.dispose();soft.dispose()
    }
  }
}
