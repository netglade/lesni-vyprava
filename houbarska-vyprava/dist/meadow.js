import {soilSampling} from './soil-sampling.js'
import * as T from './vendor/three.module.min.js'
import {random,pathDist,terrainSurface,glen,opening,moisture} from './ecology.js'
import {footprints,partGrass} from './groundcover.js'
import {lighting,noise} from './light.js'

const {cos,sin,PI,floor,max}=Math,tau=2*PI
const {smoothstep,clamp}=T.MathUtils

// Build each plant once. Open, twisted ribbons have a dark sheath, a paler
// blade and a fine point. All dimensions below are metres at full scale.
function specimen(kind,seed){
  const rnd=random(seed),pos=[],tone=[],faces=[]
  function point(x,y,z,c,k=1){
    const i=pos.length/3
    pos.push(x,y,z)
    tone.push((c>>16)/255*k,((c>>8)&255)/255*k,(c&255)/255*k)
    return i
  }
  function strip(i){faces.push(i-2,i-1,i,i,i-1,i+1)}
  function leaf(x,y,z,angle,length,lean,width,hue,stemLeaf=false){
    const X=cos(angle),Z=sin(angle),twist=(rnd()-.5)*2.7
    const light=.76+.37*rnd(),curl=.28+.64*lean
    for(let i=0;i<5;i++){
      const t=i*.25,d=length*lean*(.27*t+.73*t*t),a=angle+twist*t
      const u=x+d*X,v=z+d*Z,h=y+length*t*(1-curl*t*t*.72)
      if(i===4){
        const q=point(u,h,v,hue,light*1.22)
        faces.push(q-2,q-1,q)
      }else{
        const w=width*(stemLeaf?(.19+.86*sin(PI*t)):(1-.68*t))
        const k=light*(.39+.78*t)
        const q=point(u+w*sin(a),h,v-w*cos(a),hue,.86*k)
        point(u-w*sin(a),h+w*.28,v+w*cos(a),hue,1.14*k)
        if(i)strip(q)
      }
    }
  }
  // Slim three-sided stems stay visible from every bearing.
  function stalk(x,y,z,X,Y,Z,w,c){
    const base=pos.length/3
    for(let j=0;j<3;j++){
      const a=j*tau/3,h=cos(a)*w,v=sin(a)*w
      point(x+h,y,z+v,c,.73+.14*j)
      point(X+h*.81,Y,Z+v*.81,c,.93+.12*j)
    }
    for(let j=0;j<3;j++){
      const a=base+2*j,b=base+2*((j+1)%3)
      faces.push(a,b,a+1,b,b+1,a+1)
    }
  }
  function panicle(a,l){
    const X=cos(a)*l*.26,Z=sin(a)*l*.26
    const at=t=>[X*t*t,l*t,Z*t*t]
    for(let j=0;j<4;j++)stalk(...at(j/4),...at((j+1)/4),.00127-.00018*j,0xb89c54)
    for(let j=0;j<11;j++){
      const t=.73+j*.026,b=a+j*2.4,r=(1.03-t)*(.03+.08*rnd())
      const [x,y,z]=at(t),u=x+r*cos(b),v=z+r*sin(b),h=y+.009+.025*rnd()
      stalk(x,y,z,u,h,v,.00045,0xcdb274)
      const w=.0014+.0012*rnd(),k=point(u,h-.005,v,0x927039)
      point(u+w*sin(b),h+.003,v-w*cos(b),0xe2c784)
      point(u-w*sin(b),h+.003,v+w*cos(b),0xc19d5b)
      point(u+.004*cos(b),h+.014,v+.004*sin(b),0xefd596)
      faces.push(k,k+1,k+2,k+1,k+2,k+3)
    }
  }
  function blossom(){
    const white=kind==='daisy',blue=kind==='violet'
    const l=white?.315:blue?.278:.217,X=.042,Z=-.015
    const at=t=>[X*t*t,l*t,Z*t*t]
    for(let j=0;j<4;j++){
      stalk(...at(j/4),...at((j+1)/4),.00169-j*.00021,0x739139)
      leaf(...at(j/6),j*2.4,.108-.014*j,.72,.008,0x628937,true)
    }
    const rays=white?17:blue?9:5,hue=white?0xfff9df:blue?0x9987ed:0xffc72b
    const radius=white?.024:blue?.018:.014,head=radius*.335
    // Tilt the whole flower head, then curl the petals independently.
    const tip=(a,r,w,y,c,k)=>{
      const dx=cos(a)*r-sin(a)*w,dz=sin(a)*r+cos(a)*w
      return point(X+dx,l+y+.38*dx-.17*dz,Z+dz,c,k)
    }
    const center=point(X,l+.005,Z,blue?0xdebcf5:0xffbe24)
    for(let i=0;i<rays;i++){
      const a=i*tau/rays,b=a+tau/rays
      const p=tip(a,head,0,.001,blue?0x7955bc:0xc07415,.96)
      tip(b,head,0,.001,blue?0x9d73d9:0xe69715,1)
      faces.push(center,p,p+1)
      const length=radius*(.86+.25*rnd()),width=length*(white?.15:blue?.32:.53)
      const roll=(rnd()-.5)*.004,rise=(white?-.004:.006)+.006*rnd()
      for(let j=0;j<=3;j++){
        const t=j/3,h=rise*t*t+.004*sin(PI*t)
        const r=length*(.23+.77*t),w=width*[.23,.84,1,.62][j]
        const q=tip(a,r,w,h+roll,hue,.64+.38*t)
        tip(a,r,-w,h-roll,hue,.82+.26*t)
        if(j)strip(q)
      }
    }
  }
  if(kind==='grass'){
    for(let i=0;i<13;i++){
      const a=i*2.4+.34*rnd(),r=.035*rnd()
      leaf(r*cos(a),0,r*sin(a),a,.116+.198*rnd(),.18+.68*rnd(),.0023+.0029*rnd(),
        [0x90ad43,0x7d9835,0xa7b652,0x698333,0x9eae44][i%5])
    }
  }else if(kind==='straw'){
    panicle(.2,.44);panicle(2.84,.337)
    for(let i=0;i<5;i++)leaf(0,0,0,i*2.4,.19+.16*rnd(),.31+.51*rnd(),.0029,0xc5ac69)
  }else blossom()
  return {position:new T.Float32BufferAttribute(pos,3),tone:new T.Float32BufferAttribute(tone,3),
    index:new T.Uint16BufferAttribute(faces,1)}
}

// Samples are independent of view distance, collected state and the random
// streams used to place the rest of the forest. Low plants fill the spaces
// between caps while tall culms and flower heads keep a wider clearance.
export function meadowPlants(world,occupied,plant){
  const fruit=footprints(),ground=terrainSurface()
  for(const f of world.finds)fruit.add(f.x,f.z,.075+.068*f.scale)
  const open=(x,z,r)=>pathDist(x,z)>.48+r&&!occupied.near(x,z,r)
  const autumn=max(0,(world.month-8)/3)
  function grow(kind,x,z,s,width,dry,rnd){
    plant(kind,x,ground(x,z)-.009,z,s,width,dry,rnd()*tau)
  }
  const field=random(world.seed^0x1e6af)
  // Two overlapping scales leave runs of bent, short grass between tall
  // islands. Stems ripen first on the thin, drier shoulder of each mound.
  for(let i=0;i<34500;i++){
    const x=26*field()-13,z=24*field()-20,edge=opening(x,z)
    if(!edge||!open(x,z,.036))continue
    const wet=moisture(x,z),wind=noise(x*.68,z*.68),fold=noise(x*1.81,z*1.81)
    const mass=smoothstep(.47*noise(.56*x+.16*z,.53*z)+.27*noise(x*2.7,z*2.7)+
      .26*noise(4.5*x-1.6*z,2.1*z)+.17*(wet-.48),.26,.75)
    if(field()>edge*(.24+.84*mass)*smoothstep(pathDist(x,z),.49,1.08))continue
    const dry=clamp(.08+(.55-wet)*.94+.49*(wind+fold-1)+.47*autumn+.46*(field()-.5),0,1)
    let scale=(.26+1.12*mass)*(.46+.85*field())*(.74+.26*edge)
    if(fruit.near(x,z,.015))continue
    if(fruit.near(x,z,.13+.27*scale))scale*=.24+.19*field()
    grow('grass',x,z,scale,.49+.62*scale,dry,field)
    if(scale>.57&&field()<.056+.102*dry&&!fruit.near(x,z,.53)){
      grow('straw',x,z,.52+.48*scale,.85+.3*field(),0,field)
    }
  }

  // Small colonies, sharing a species and bloom time, on light grassland.
  const bloom=random(world.seed^0x8233c)
  const season=[1,.98,.89,.76,.19,0][world.month-6]
  for(let i=0;i<280;i++){
    const X=bloom()*24-12,Z=bloom()*22-19,wet=moisture(X,Z)
    const roll=bloom(),kind=roll<.41?'daisy':roll<.64+.24*(wet-.42)?'yellow':'violet'
    if(bloom()>season*opening(X,Z)*smoothstep(wet,.04,.42))continue
    const size=.79+.51*bloom()
    for(let j=0,n=3+floor(8*bloom());j<n;j++){
      const a=bloom()*tau,r=.62*bloom()**.76,x=X+r*cos(a),z=Z+r*sin(a)
      if(!open(x,z,.085)||fruit.near(x,z,.51)||bloom()>opening(x,z))continue
      grow(kind,x,z,size*(.68+.54*bloom()),.82+.45*bloom(),0,bloom)
    }
  }

  // Thin, pale grasses in gaps among birches, fading into the fern beds.
  for(const t of world.trees){
    if(t.type!=='briza'||t.x*t.x+t.z*t.z>63**2)continue
    const rnd=random(world.seed^Math.imul(t.index+1,0x331dfa))
    for(let j=0;j<12;j++){
      const a=tau*rnd(),r=1+2.6*rnd(),X=t.x+r*cos(a),Z=t.z+r*sin(a)
      const strength=(1-glen(X,Z))*.84
      if(rnd()>strength*(.21+noise(X*.72,Z*.72))*(1-opening(X,Z)))continue
      for(let k=0;k<11;k++){
        const x=X+.73*(rnd()-.5),z=Z+.73*(rnd()-.5)
        if(!open(x,z,.05)||fruit.near(x,z,.23))continue
        const scale=.31+.55*rnd()
        grow('grass',x,z,scale,.84*scale+.19,.23+.46*rnd(),rnd)
      }
    }
  }
}

export function meadow(scene,world,light,occupied,shade){
  const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:light,
    vertexShader:lighting+partGrass+`
      ${light.soilMap?soilSampling:''}
      attribute vec4 root,habit;
      attribute vec3 tone;
      varying vec3 wp,col;
      varying float lift,fade;
      void main(){
        mat2 spin=mat2(habit.x,habit.y,-habit.y,habit.x);
        vec2 spread=spin*position.xz*habit.z;
        float h=position.y*root.w;
        wp=root.xyz+vec3(spread.x,h,spread.y);
        ${light.soilMap?'wp.y+=soilLift(root.xz);':''}
        float wave=sin(time*1.72+root.z*1.31+root.x);
        wp.xz+=vec2(1.,.43)*h*h*(.035*wave+.39*bendWind(root.xyz,time));
        partGrass(wp,root.xyz);
        fade=smoothstep(10.,16.,distance(root.xz,cameraPosition.xz));
        col=mix(tone,vec3(1.21,.97,.56)*tone.g,habit.w);
        lift=smoothstep(.0,.19,h);
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:lighting+`
      varying vec3 wp,col;
      varying float lift,fade;
      void main(){
        vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
        if(n.y<0.)n=-n;
        if(fade>fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
        n=normalize(n+vec3(0.,.39,0.));
        float shadeAtRoot=texture2D(shade,wp.xz/144.+.5).r;
        float ao=mix(.53+.33*shadeAtRoot,1.,lift);
        vec3 color=lambert(col,n,sunAt(wp,n)*.80,ao,.64);
        gl_FragColor=vec4(pow(max(vec3(.0),exposed(color,wp)),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`
  })
  const beds=new Map(),templates=new Map()
  meadowPlants(world,occupied,(kind,x,y,z,s,width,dry,a)=>{
    if(kind==='grass'&&s>.6)shade.shadow(x,z,.117*width,.32)
    const key=kind+':'+(floor(x/9)+256*floor(z/9))
    if(!beds.has(key))beds.set(key,{kind,roots:[],shape:[]})
    const b=beds.get(key)
    b.roots.push(x,y,z,s)
    b.shape.push(cos(a),sin(a),width,dry)
  })
  for(const {kind,roots,shape} of beds.values()){
    if(!templates.has(kind))templates.set(kind,specimen(kind,world.seed^0x1ca9))
    const {position,tone,index}=templates.get(kind),geo=new T.InstancedBufferGeometry()
    geo.setIndex(index);geo.setAttribute('position',position);geo.setAttribute('tone',tone)
    geo.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),4))
    geo.setAttribute('habit',new T.InstancedBufferAttribute(new Float32Array(shape),4))
    geo.instanceCount=roots.length/4
    geo.boundingBox=new T.Box3().setFromBufferAttribute(geo.attributes.root).expandByScalar(.86)
    geo.boundingSphere=geo.boundingBox.getBoundingSphere(new T.Sphere())
    const m=new T.Mesh(geo,mat)
    m.userData.drawDistance=16
    scene.add(m)
  }
}
