import * as T from './vendor/three.module.min.js'
import {random,moisture,pathDist,terrainSurface,sign,distance} from './ecology.js'
import {footprints} from './groundcover.js'
import {antPath} from './insect-habitats.js'
import {lighting} from './light.js'
import {rainReflection} from './rain.js'

const {sin,cos,PI,min,max,floor,round}=Math,tau=2*PI
const V=(x,y,z)=>new T.Vector3(x,y,z),up=V(0,1,0)
const seedAt=(seed,x,z)=>seed^Math.imul(round(x*100),7919)^Math.imul(round(z*100),5711)

// A separate draw per site leaves the existing landscape and find indices intact.
export function woodAge(seed,x,z){
  return T.MathUtils.clamp(.85*random(seedAt(seed,x,z))()+.32*moisture(x,z)-.09,0,1)
}

// Even in a wet hollow, newly fallen bark stays clear. The ground contact,
// bark texture, torn edges and raised moss beds all use the same succession.
const fresh=.38,established=.72
export function logMoss(age){
  return T.MathUtils.smoothstep(age,fresh,established)
}

// The grain runs along local X, including on the low-resolution scan. Strips
// of light sapwood are longest during the middle stage. A dark inner margin
// and short splits follow the same fibres as the lifting edge of the bark.
export const weathering=`
#ifdef DEADWOOD
varying vec3 localWood;
varying float decay;
uniform sampler2D sapwood;
float logMoss(){
  return smoothstep(${fresh},${established},decay);
}
float weather(inout vec3 c,inout vec3 n){
  vec2 p=wp.xz+wp.y*vec2(.51,-.71);
  float patches=.49*noise2(p*4.8)+.31*noise2(p*15.3)+.20*noise2(p*69.);
  float rot=smoothstep(.57,.89,decay);
  float tuft=.56*patches+.28*humidity+.34*decay+.27*N.y;
  #ifdef LOG
    vec3 q=localWood;
    #ifdef HEAVY_LOG
      float across=q.z+.058+.19*(q.y-.54);
      float crown=smoothstep(.26,.55,q.y);
      float width=.113;
    #else
      float across=q.z+.018+.18*(q.y-.13);
      float crown=smoothstep(.061,.154,q.y);
      float width=.054;
    #endif
    float grain=across+.009*sin(q.x*6.+4.*decay)+.012*noise2(vec2(q.x*5.,across*24.));
    vec2 uv=vec2(grain,q.x)+decay*8.;
    float fibre=noise2(uv*vec2(179.,8.));
    float shred=noise2(uv*vec2(46.,3.2));
    float ripple=.61*shred+.21*fibre+.18*patches;
    float opening=1.-length(vec2((q.x-.81-.21*sin(decay*45.))/.73,grain/width));
    float peel=max(.81*(ripple-.64),opening*.19+.52*(ripple-.51))*crown;
    float season=smoothstep(.13,.33,decay)*(1.-smoothstep(.59,.82,decay));
    float edge=peel-.13*(1.-season);
    float exposedWood=smoothstep(.008,.066,edge)*season*crown;
    vec3 wood=texture2D(sapwood,uv*vec2(1.86,.94)).rgb;
    float value=dot(wood,vec3(.29,.57,.14));
    vec3 honey=vec3(.727,.545,.339)*(.49+.84*value+.26*fibre+.115*shred);
    honey=mix(honey,honey.ggg*vec3(1.12,1.04,.94),smoothstep(.37,.75,decay));
    c*=1.-.23*season*crown*(1.-smoothstep(.0,.029,abs(edge)));
    c=mix(c,honey*(.85+.22*patches),exposedWood*.87);
    n=normalize(mix(n,N,.48*exposedWood));
    c*=mix(1.,.51+.50*ripple,rot);
    tuft-=.28*exposedWood;
  #else
    // Keep islands of cracked end grain between the cushions.
    tuft+=.067+.091*(1.-smoothstep(.07,.31,h));
  #endif
  vec3 weights=N*N;
  weights/=max(.001,dot(weights,vec3(1.)));
  vec3 carpet=texture2D(moss,wp.zy*1.72).rgb*weights.x+texture2D(moss,wp.xz*1.72).rgb*weights.y+
              texture2D(moss,wp.xy*1.72).rgb*weights.z;
  float cover=smoothstep(.85,1.015,tuft+.13*(carpet.g-.33));
  #ifdef LOG
    cover*=logMoss();
  #endif
  c=mix(c,c*vec3(.77,.85,.67),.4*rot);
  c=mix(c,(carpet*vec3(.92,1.04,.72)+vec3(.067,.08,.019))*(.74+.51*patches),cover);
  n=normalize(mix(n,N,cover*.57));
  return cover;
}
#endif
`

// A single material serves roots, fractured trunks and branch fans. The
// channels describe exposed fibre, clinging earth, occlusion and moss cover.
function surface(uniforms,maps){
  const mat=new T.ShaderMaterial({side:T.DoubleSide,
    uniforms:{...uniforms,woodMap:{value:maps.tramy}},
    vertexShader:`
      attribute vec4 tissue;
      varying vec3 wp,N;
      varying vec4 skin;
      varying vec2 tex;
      void main(){
        wp=position;N=normal;skin=tissue;tex=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:lighting+rainReflection+`
      uniform sampler2D ridged,ridgedN,woodMap,ground,moss;
      varying vec3 wp,N;
      varying vec4 skin;
      varying vec2 tex;
      void main(){
        float fade=smoothstep(25.,29.,distance(wp.xz,cameraPosition.xz));
        if(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<fade)discard;
        vec2 p=wp.xz+wp.y*vec2(.73,-.46);
        vec2 side=vec2(wp.z+.64*wp.x,wp.y-.27*wp.x);
        float grit=noise2(p*246.);
        float rough=.37*noise2(p*12.)+.31*noise2(side*41.)+.15*noise2(side*124.)+.17*grit;
        float crack=noise2(tex*vec2(103.,8.));
        vec2 t=tex+vec2(.009*(rough-.5),.004*(crack-.5));
        vec3 rind=texture2D(ridged,t).rgb;
        vec2 xy=texture2D(ridgedN,t).rg*2.-1.;
        vec3 n=normalize(N);
        if(dot(n,cameraPosition-wp)<0.)n=-n;
        vec3 u=cross(dFdy(wp),n),v=cross(n,dFdx(wp));
        vec2 tx=dFdx(t),ty=dFdy(t);
        vec3 U=u*tx.x+v*ty.x,V=u*tx.y+v*ty.y;
        vec3 relief=(U*xy.x+V*xy.y)*inversesqrt(max(1.e-14,max(dot(U,U),dot(V,V))));
        float bare=smoothstep(.35,.68,skin.r+.42*(crack-.5)+.28*(rough-.5));
        vec3 fibre=texture2D(woodMap,t*vec2(1.23,.74)).rgb;
        vec3 sap=vec3(.706,.528,.343)*(.36+.83*fibre.g+.31*crack+.19*rough);
        vec3 c=mix(rind*vec3(.79,.744,.691),sap,bare);
        vec3 weight=n*n;
        vec3 earth=texture2D(ground,wp.zy*1.83).rgb*weight.x+texture2D(ground,wp.xz*1.83).rgb*weight.y
                  +texture2D(ground,wp.xy*1.83).rgb*weight.z;
        c=mix(c,earth*vec3(.68,.62,.56)*(.36+1.12*rough+.26*noise2(side*175.)),skin.g);
        float green=smoothstep(.65,.84,rough+.17*n.y+.035*skin.g)*(1.-bare);
        c=mix(c,texture2D(moss,p*1.51).rgb*vec3(.97,1.04,.84),green*.74*skin.a);
        c*=.81+.24*rough+.11*grit;
        n=normalize(n+relief*(1.-.78*bare)+vec3(grit-.5,rough-.5,.5-grit)*.24);
        float ao=skin.b*(.81+.19*texture2D(shade,wp.xz*(1./144.)+.5).r);
        float light=sunAt(wp,n);
        vec3 col=lambert(c,n,light,ao,.032)+.19*rainReflection(n,normalize(cameraPosition-wp),.76,light,ao);
        gl_FragColor=vec4(pow(max(vec3(.0),exposed(col,wp)),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`})
  mat.userData.sunCaster='SOLID'
  return mat
}

class Wood {
  pos=[];uv=[];skin=[];index=[]
  point(p,u,v,bare,soil,shade){
    this.pos.push(p.x,p.y,p.z);this.uv.push(u,v);this.skin.push(bare,soil,shade,this.growth)
    return this.pos.length/3-1
  }
  strip(i,stride){
    const j=i-stride
    this.index.push(j-1,j,i,j-1,i,i-1)
  }
  mesh(scene,mat){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('tissue',new T.Float32BufferAttribute(this.skin,4))
    g.setIndex(this.index);g.computeVertexNormals();g.computeBoundingBox()
    const m=new T.Mesh(g,mat)
    m.name='Mrtvé dřevo';m.userData.drawDistance=30;m.raycast=()=>{}
    scene.add(m)
  }
}

// Parallel transport keeps a fork's cross section from spinning at each bend.
// Radius, surface state and grain coordinates continue through every joint.
function limb(b,points,widths,sides,phase,peel=.12,soil=0,detached=false){
  let across,length=phase
  const last=points.length-1
  for(let i=0;i<=last;i++){
    const p=points[i],w=widths[i],axis=points[min(i+1,last)].clone().sub(points[max(0,i-1)]).normalize()
    if(!across)across=Math.abs(axis.y)>.84?V(0,0,1):up.clone()
    across.addScaledVector(axis,-axis.dot(across)).normalize()
    const side=V().crossVectors(axis,across)
    if(i)length+=p.distanceTo(points[i-1])
    const ring=b.pos.length/3
    if(!i&&detached){
      // Fallen sprays have a visible butt. Give its broken face a separate
      // ring so the cut cannot round off the normals on the bark.
      const centre=b.point(p.clone().addScaledVector(axis,w*.24),phase,length,1,0,.62)
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides,r=w*(1+.083*(sin(a*3+phase)+.47*sin(5*a+.8*length)))
        const q=p.clone().addScaledVector(across,cos(a)*r).addScaledVector(side,sin(a)*r)
        const k=b.point(q,phase+w*cos(a),length+w*sin(a),.83,0,.84)
        if(j)b.index.push(centre,k,k-1)
      }
    }
    for(let j=0;j<=sides;j++){
      const a=tau*j/sides,groove=sin(a*3+phase)+.47*sin(5*a+.8*length)
      const r=w*(1+.083*groove)
      const q=p.clone().addScaledVector(across,cos(a)*r).addScaledVector(side,sin(a)*r)
      if(i===last)q.addScaledVector(axis,w*(.28*groove+.13*sin(7*a)))
      const raw=peel+.22*sin(a*2+phase+length*.94)+(i===last?.21:0)
      const k=b.point(q,phase+a*widths[0]*1.4,length*1.47,raw,soil,.8+.15*i/last+.07*groove)
      if(i&&j)b.strip(k,sides+1)
    }
    if(i===last){
      const c=b.point(p.clone().addScaledVector(axis,-w*.23),phase,length,1,0,.68)
      for(let j=0;j<sides;j++)b.index.push(c,ring+j,ring+j+1)
    }
  }
}

function snapped(b,host,rnd){
  const {s,x,z,mat,key}=host
  const r=(key==='oldoak'?.237:.18)*s,h=(1.34+1.53*rnd())*s
  const y=mat.elements[13],phase=tau*rnd(),lean=.06+.18*rnd()
  const at=t=>V(x+lean*t*s*cos(phase)+.032*sin(t*4.8)*s,y+h*t,z+lean*t*s*sin(phase)+.02*sin(t*7.1)*s)
  const sides=48,rows=[0,.11,.25,.49,.72,.86,1],crown=[]
  const jag=Array.from({length:sides},()=>rnd())
  // A diagonal break, with angular splinters on its high side. Fold the
  // exposed rim down into the shaded cavity instead of using a flat lid.
  for(let i=0;i<rows.length+3;i++){
    const t=rows[min(rows.length-1,i)],inset=max(0,i-rows.length+1)
    for(let j=0;j<=sides;j++){
      const a=tau*j/sides,d=cos(a-phase)
      const crack=jag[j%sides],splinter=.38*d+.12*sin(5*a+phase)+.44*crack**3
      const end=(splinter-.11)*min(.48*s,.32*h)
      const lift=end*t**7
      let w=r*(1.13-.35*t+.20*(1-t)**9+.054*cos(a*5+phase+t)+.081*sin(3*a+phase-.42*t)+.035*sin(14*a))
      if(inset)w*=[1,.87,.61,.09][inset]
      const p=at(t)
      p.x+=w*cos(a);p.z-=w*sin(a)
      p.y+=lift*[1,.99,.42,.12][inset]-[0,.018,.17,.48][inset]*s
      const exposed=inset?1:.074+.32*cos(a*3+phase+t)+.16*sin(7*a+t*3)+.44*t**3+.24*crack
      const k=b.point(p,j/sides*2,phase+p.y*1.32,exposed,0,[.98,.97,.56,.11][inset])
      if(i&&j)b.strip(k,sides+1)
      if(!inset&&t===1)crown.push(p)
    }
  }
  for(let i=0;i<9;i++){
    const j=floor(rnd()*sides),p=crown[j],dir=p.clone().sub(at(1));dir.y=0;dir.normalize()
    const w=r*(.043+.078*rnd()),tip=p.clone().addScaledVector(dir,w*(rnd()-.2))
    tip.y+=s*(.035+.22*rnd()**2)
    limb(b,[p.clone().addScaledVector(dir,-w).addScaledVector(up,-s*.12),p,tip],[w*1.4,w*.9,w*.14],5,phase+j,.82)
  }
  for(let i=0,count=2+floor(4*rnd());i<count;i++){
    const t=.32+.47*rnd(),p=at(t),a=phase+i*2.39+rnd()*.62
    const l=r*(1.35+1.69*rnd()),w=r*(.103+.113*rnd())
    const point=(k,rise)=>p.clone().add(V(l*k*cos(a+k*.2),l*rise,l*k*sin(a+k*.2)))
    limb(b,[p,point(.43,.11),point(.74,.19),point(1,.17+.28*rnd())],[w*1.7,w*1.24,w*.88,w*.58],9,phase+i,.23)
  }
}

// A ragged slab of earth under the root collar. The smaller clods share its
// local axes, but overlap at different depths and follow individual roots.
function clod(b,at,rnd,x,y,z,depth,height,width,n){
  const phase=rnd()*tau
  for(let i=0;i<=n/2;i++){
    const t=PI*(2*i/n-.5)
    let first
    for(let j=0;j<=n;j++){
      const a=tau*j/n,k=.94+.13*sin(3*a+phase+t)+.11*cos(5*a+2*t)+.18*(rnd()-.5)
      const u=cos(t)*k
      const p=j===n?first:at(x+depth*sin(t)*(1+.39*cos(t)*(rnd()-.5)),y+height*u*cos(a),z+width*u*sin(a))
      if(!j)first=p
      const q=b.point(p,p.z*1.52,p.y*1.55,0,.92,.52+.29*rnd())
      if(i&&j)b.strip(q,n+1)
    }
  }
}

function rootPlate(b,host,rnd,shade){
  const {mat,s}=host
  const at=(x,y,z)=>V(x,y,z).applyMatrix4(mat)
  const base=at(1.86,.42,-.04),slope=.16+.18*rnd()
  const root=(x,y,z)=>at(1.86+x+slope*(y-.42),y,z-.04)
  clod(b,root,rnd,0,.33,-.055,.23,.47,.49,26)
  // The heel still carries packed earth. Higher up it drops out between
  // the roots, leaving gaps, torn fibres and short strands hanging down.
  for(let i=0;i<35;i++){
    const a=2.4*i,r=.22+.29*rnd(),w=.061+.127*rnd()
    clod(b,root,rnd,.19*rnd(),.32+r*cos(a)*.89,r*sin(a),w*.93,w,w*1.16,10)
  }
  for(let i=0;i<25;i++){
    const main=i<9,a=i*2.39996+rnd()*.71,turn=(rnd()-.5)*1.13,side=rnd()<.22?-1:1
    const l=main?.55+.51*rnd():.4+.49*rnd(),w=(main?.046+.063*rnd():.012+.027*rnd())*s
    const phase=rnd()*tau,dx=.11+.24*rnd(),dy=(rnd()-.5)*.24,dz=(rnd()-.5)*.32
    const chain=[],widths=[]
    for(let j=0;j<=10;j++){
      const t=j/10,angle=a+turn*t+.17*sin(phase+t*6.2),d=t*l*(1+.18*cos(a))
      const x=side*(.06+dx*sin(t*PI*.72)+.036*sin(t*13+phase))
      const p=root(j?x:-.092,.42+dy+d*cos(angle)-.17*t**4,dz+d*sin(angle))
      chain.push(p);widths.push(w*((1-t)**1.37+.101)*(1+.17*sin(t*12.1+phase)))
      if(main&&(j===2||j===5)&&rnd()<.86)clod(b,root,rnd,x,.42+dy+d*cos(angle),dz+d*sin(angle),.10,.096,.124,8)
    }
    limb(b,chain,widths,main?9:5,phase,.12,.24+.35*rnd())
    for(let k=0;k<(main?8:3);k++){
      const j=2+floor(rnd()*8),p=chain[j]
      const axis=chain[j+1].clone().sub(chain[j-1]).normalize()
      const v=V(rnd()-.42,rnd()-.63,rnd()-.5).normalize()
      const span=(.14+.29*rnd())*s,r=widths[j]*(.21+.34*rnd())
      const twig=[p],radii=[r],sag=rnd()*.86
      for(let m=1;m<=6;m++){
        const t=m/6,q=p.clone().addScaledVector(axis,span*t*.68)
        q.addScaledVector(v,span*(.61*t+.14*sin(t*5))).y-=span*(.31+sag)*t*t
        q.x+=.016*s*sin(phase+t*11);q.z+=.021*s*sin(phase+t*8)
        twig.push(q);radii.push(r*(1-.92*t))
      }
      limb(b,twig,radii,5,phase+k,.22,.11)
      if(r>.006){
        const q=twig[3],tip=twig[6].clone().addScaledVector(v,-.13*s)
        tip.y-=.064*s
        limb(b,[q,q.clone().lerp(tip,.57).addScaledVector(axis,-.028*s),tip],[r*.3,r*.16,.0015],4,phase,.27)
      }
    }
  }
  shade.shadow(base.x,base.z,s*1.22,.84)
}

// Bucket the top triangles once per shared scan. A vertical probe for a
// strip vertex then tests a handful of faces instead of the full trunk.
const tops=new WeakMap()
function crownHeight(geometry){
  if(tops.has(geometry))return tops.get(geometry)
  const cells=new Map(),cell=x=>floor(32*x),a=V(),b=V(),c=V()
  const {position}=geometry.attributes,tri=geometry.index.array
  for(let i=0;i<tri.length;i+=3){
    a.fromBufferAttribute(position,tri[i]);b.fromBufferAttribute(position,tri[i+1]);c.fromBufferAttribute(position,tri[i+2])
    if(max(a.x,b.x,c.x)<0||min(a.z,b.z,c.z)>.21||max(a.z,b.z,c.z)<-.26)continue
    for(let u=cell(min(a.x,b.x,c.x));u<=cell(max(a.x,b.x,c.x));u++){
      for(let v=cell(min(a.z,b.z,c.z));v<=cell(max(a.z,b.z,c.z));v++){
        const key=u+256*v
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(i)
      }
    }
  }
  const ray=new T.Ray(V(),V(0,-1,0)),hit=V()
  function height(x,z){
    ray.origin.set(x,1,z)
    let y=-Infinity
    for(const i of cells.get(cell(x)+256*cell(z))??[]){
      a.fromBufferAttribute(position,tri[i]);b.fromBufferAttribute(position,tri[i+1]);c.fromBufferAttribute(position,tri[i+2])
      if(ray.intersectTriangle(a,b,c,false,hit))y=max(y,hit.y)
    }
    return y
  }
  tops.set(geometry,height)
  return height
}

// Trace only the upper surface, where strips curl away from the crown.
// The two short sides start just inside the original scan. A dark inner
// layer, a pale lip and the ridged outer face give each strip thickness.
function peeling(b,host,rnd){
  const {mat,geometry,key}=host,heavy=key==='timber'
  const height=crownHeight(geometry)
  const scale=heavy?1:.52
  for(let i=0;i<3;i++){
    const side=i%2?1:-1,start=.38+.39*i+.08*rnd(),span=(.23+.18*rnd())*(i===2?-1:1)
    const edge=(heavy?-.055:-.018)+side*scale*(.065+.03*rnd()),w=(.042+.054*rnd())*scale
    const flap=[],count=9,across=5,phase=rnd()*tau
    for(let j=0;j<=count;j++)for(let k=0;k<=across;k++){
      const u=j/count,v=k/across,tip=.82+.17*sin(k*7.4+phase)+.17*rnd()
      const x=start+span*u*tip,z=edge-side*w*(v-.37+.09*sin(6*u+phase)+.1*rnd())
      const p=V(x,height(x,z),z)
      if(p.y<(heavy?.38:.085))continue
      const lift=.034*u*u+.018*v*v+.017*sin(PI*u)*v
      p.y+=scale*(lift-.011+.003*sin(k*2))
      flap.push([p,u,v])
    }
    if(flap.length!==(count+1)*(across+1))continue
    for(let layer=0;layer<=1;layer++){
      const stride=across+1,size=flap.length
      for(const [p,u,v] of flap){
        const q=p.clone().addScaledVector(up,-.007*scale*layer).applyMatrix4(mat)
        const k=b.point(q,phase+w*v*1.67,p.x*1.66,layer?.86:.13+.29*v,0,layer?.57:.97)
        if(u&&v)b.strip(k,stride)
        if(!layer)continue
        if(u&&(v===0||v===1))b.index.push(k,k-stride,k-size,k-size,k-stride,k-stride-size)
        if(v&&u===1)b.index.push(k,k-1,k-size,k-size,k-1,k-size-1)
      }
    }
  }
}

// Pick actual vertices on the upward-facing scan, then gather a few mats in
// a crescent. Keep the pore faces and the growing lips of shelves clear.
function cushions(host,rnd,moss,shelves){
  const {geometry,mat,s,age,key,x,z}=host
  const humid=moisture(x,z),log=key==='fallen'||key==='timber'
  const amount=min(1,.75*humid+.68*age)*(log?logMoss(age):1)
  if(amount<.54)return
  const {position,normal}=geometry.attributes,p=V(),n=V()
  const patches=log?3:2,span=key==='fallen'?.07:.15
  const anchors=[]
  for(let i=0;i<patches;i++){
    let centre
    for(let j=0,count=0;j<122&&count<3+4*amount;j++){
      const k=floor(rnd()*position.count)
      if(normal.getY(k)<.53||position.getY(k)<(log?.09:.125))continue
      p.fromBufferAttribute(position,k).applyMatrix4(mat)
      const size=span*s*(.42+.48*rnd())
      if(centre&&p.distanceTo(centre)>span*s*1.45)continue
      if(anchors.some(q=>q.distanceTo(p)<size*.63))continue
      if(shelves.some(q=>q.p.distanceTo(p)<q.r+size*.81))continue
      centre??=p.clone()
      anchors.push(p.clone())
      n.fromBufferAttribute(normal,k).transformDirection(mat)
      moss.add(p.clone().addScaledVector(n,-.0025),n,size,amount)
      count++
    }
  }
}

// Wind-broken sprays land in a rough fan. Every main segment follows the
// triangulated floor. The forks start from joints shared with the shaft.
function fan(b,host,rnd,ground,free,shade){
  const a=rnd()*tau,d=.87+.32*rnd(),x=host.x+d*cos(a),z=host.z+d*sin(a)
  if(!free(x,z,.24))return
  const direction=a+(rnd()-.5)*2.8
  const at=(x,z,h)=>V(x,ground(x,z)+h,z)
  let branches=0
  for(let i=0;i<5;i++){
    const len=(i?.52+.72*rnd():1.48)*(.77+.27*host.s),w=(i?.013+.018*rnd():.044)*host.s
    let angle=direction+(i?(rnd()-.5)*1.61:0)
    const path=[at(x+(rnd()-.5)*.47,z+(rnd()-.5)*.47,w*.68)],widths=[w]
    for(let j=1;j<=7;j++){
      const t=j/7,p=path[j-1],r=w*(1-.89*t)
      angle+=(rnd()-.5)*.44
      const q=at(p.x+cos(angle)*len/7,p.z+sin(angle)*len/7,r*.73+sin(t*PI)*(.014+.023*rnd()))
      path.push(q);widths.push(r)
    }
    if(path.some(p=>!free(p.x,p.z,.103)))continue
    branches++
    limb(b,path,widths,7,rnd()*tau,.13+.27*rnd(),0,true)
    for(let j=1;j<6;j++){
      const p=path[j]
      shade.shadow(p.x,p.z,.14,.29)
      if(rnd()<.25)continue
      const sign=j%2?1:-1,az=Math.atan2(path[j+1].z-p.z,path[j+1].x-p.x)+sign*(.39+.74*rnd())
      const l=len*(.14+.27*rnd()),r=widths[j]*.54
      const step=(p,a,t,h)=>at(p.x+l*t*cos(a),p.z+l*t*sin(a),h)
      const mid=step(p,az,.42,.028+r),end=step(mid,az+.31*sign,.58,.012+.12*rnd()**3)
      if(!free(mid.x,mid.z,.12)||!free(end.x,end.z,.12))continue
      limb(b,[p,mid,end],[r,r*.68,.0019],5,rnd()*tau,.22)
      const tip=step(mid,az-.76*sign,.37,.025+.072*rnd())
      if(free(tip.x,tip.z,.12))limb(b,[mid,tip],[r*.41,.0013],4,rnd()*tau,.27)
    }
  }
  return branches
}

// Finalise the shared transforms before beetles trace their routes on the bark.
export function settleLogs(hosts,sites){
  const ground=terrainSurface()
  for(const host of hosts){
    const {x,z,key,age,s,mat:frame}=host
    host.shelves=sites.filter(site=>site.host===key&&Math.hypot(site.p.x-x,site.p.z-z)<1.36*s)
    if(host.shelves.length||(key!=='timber'&&key!=='fallen'))continue
    // A settled trunk sinks and flattens. Leave fruiting scans and their
    // exact triangle contacts untouched, even on a steep slope.
    if(key==='timber'){
      // The thick scan bends up at its broken end. Settle that end around
      // the embedded elbow instead of lowering the whole log into the hill.
      const toe=V(1.76,.245,-.065).applyMatrix4(frame)
      const angle=T.MathUtils.clamp((toe.y-ground(toe.x,toe.z)+.01)/(2.55*s),0,.115)
      frame.multiply(new T.Matrix4().makeTranslation(-.79,0,0))
        .multiply(new T.Matrix4().makeRotationZ(-angle))
        .multiply(new T.Matrix4().makeTranslation(.79,0,0))
    }
    if(age>.63){
      const collapse=T.MathUtils.smoothstep(age,.63,.94)
      frame.scale(V(1,1-.34*collapse,1))
      frame.elements[13]-=s*.037*collapse
    }
  }
}

export function deadwood(scene,world,objects,moss,shade,uniforms,maps,plan,sites){
  const mat=surface(uniforms,maps)
  const cells=new Map(),ground=terrainSurface(),avoid=footprints()
  for(const t of [...world.trees,...world.rocks])avoid.add(t.x,t.z,t.r)
  for(const family of [plan.conifers,plan.saplings])for(const t of family)avoid.add(t.x,t.z,t.s*.2)
  for(const f of world.finds)avoid.add(f.x,f.z,.32)
  for(const nest of sites)if(nest.kind==='nest'){
    avoid.add(nest.x,nest.z,.64)
    for(let i=0;i<=48;i++){
      const p=antPath(nest,i/48)
      avoid.add(p.x,p.z,.32)
    }
  }
  const clear=(x,z,r)=>pathDist(x,z)>.69+r&&distance({x,z},sign)>1+r&&!avoid.near(x,z,r)
  const free=(x,z,r)=>clear(x,z,r)&&!objects.occupied.near(x,z,r)
  for(const host of objects.hosts){
    const {x,z,key,age,s,mat:frame}=host
    const rnd=random(seedAt(world.seed,x,z)),log=key==='timber'||key==='fallen'
    rnd() // The first sample determines decay.
    const form=rnd(),scatter=rnd(),id=floor(x/12)+256*floor(z/12)
    if(!cells.has(id))cells.set(id,new Wood())
    const b=cells.get(id)
    const shelves=host.shelves
    b.growth=log?logMoss(age):1
    if(log){
      if(age>.25&&age<.67)peeling(b,host,rnd)
      if(key==='timber'&&s>.72&&form<.42&&age<.8){
        const p=V(1.89,.43,-.04).applyMatrix4(frame)
        if(clear(p.x,p.z,.89*s)){
          rootPlate(b,host,rnd,shade)
          host.uprooted=true
          for(const d of [-.42,.42]){
            const q=V(1.89,.43,d-.04).applyMatrix4(frame)
            const obstacle={x:q.x,z:q.z,r:.195*s}
            objects.obstacles.push(obstacle);objects.occupied.add(q.x,q.z,obstacle.r)
          }
        }
      }
    }else if(form<.16&&s>.64&&clear(x,z,.49*s)&&!shelves.length){
      snapped(b,host,rnd);host.snag=true
    }
    if(!host.snag)cushions(host,rnd,moss,shelves)
    if(scatter<.28)host.fan=fan(b,host,rnd,ground,free,shade)
  }
  for(const batch of cells.values())if(batch.index.length)batch.mesh(scene,mat)
}
