import {soilSampling} from './soil-sampling.js'
import {distribute,regrowth} from './regrowth.js'
import {partGrass,footprints} from './groundcover.js'
import * as T from './vendor/three.module.min.js'
import {random,moisture,pathDist,clearing,elevation,area,start,sign,nursery,radius} from './ecology.js'
import {lighting} from './light.js'
import {lodMask} from './vegetation-lod.js'

const {cos,sin,PI,floor}=Math,TAU=2*PI
const at=(p,a,r,h)=>[p[0]+r*cos(a),p[1]+h,p[2]+r*sin(a)]
const lerp=(p,q,t)=>p.map((x,i)=>x+t*(q[i]-x))
const scale=(c,k)=>c.map(x=>x*k)

// Template sizes are in metres. Blueberry twigs, young deciduous leaders and
// arching tufts all have a dark base, a ridge and a distinct tip silhouette.
export function shoots(kind,seed,far=false){
  const rnd=random(seed),pos=[],color=[],uv=[],faces=[]
  function point(p,c,u=-1,v=0){
    pos.push(...p);color.push(...c);uv.push(u,v);return pos.length/3-1
  }
  function twig(p,q,r,s){
    if(far&&r<.002)return
    const base=pos.length/3
    const axis=new T.Vector3(q[0]-p[0],q[1]-p[1],q[2]-p[2]).normalize()
    const turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis)
    for(let i=0;i<3;i++){
      const a=TAU*i/3
      const {x,y,z}=new T.Vector3(cos(a),0,sin(a)).applyQuaternion(turn)
      point([p[0]+x*r,p[1]+y*r,p[2]+z*r],[.16,.119,.06])
      point([q[0]+x*s,q[1]+y*s,q[2]+z*s],[.285,.23,.124])
      const k=base+2*i,l=base+2*((i+1)%3)
      faces.push(k,l,k+1,k+1,l,l+1)
    }
  }
  function leaf(p,a,len,slope,c){
    const w=len*(.235+.118*rnd()),roll=(rnd()-.5)*1.21
    if(far){
      // Consume the same two random draws as the full leaf. The kite shares
      // its stalk, tip, direction and roll with the folded blade.
      const k=point(p,scale(c,.64),0,0)
      const mid=at(p,a,len*.46,len*(slope*.46+.096))
      for(const side of [-1,1])
        point(at(mid,a+side*PI*.5,w*1.14*cos(roll),w*(side*sin(roll)-.15)),scale(c,.89+side*.08),.46,side)
      point(at(p,a,len,len*slope),scale(c,1.04),1,0)
      faces.push(k,k+1,k+2,k+1,k+3,k+2)
      return
    }
    if(kind==='sapling'){
      let prev
      for(let j=0;j<=5;j++){
        const t=j/5,arch=sin(PI*t),r=w*arch**.84*(1.12-.32*t)
        const q=at(p,a,len*t,len*(slope*t+.104*arch))
        const b=point(q,scale(c,.67+.46*t+.12*arch),t,0)
        for(const sign of [-1,1]){
          const edge=at(q,a+sign*PI*.5,r*cos(roll),r*(sign*sin(roll)-.15+.09*sin(t*16+a)))
          point(edge,scale(c,(.65+.33*t)*(.95+sign*.084)),t,sign)
        }
        if(j)for(const d of [1,2]){
          if(j>1)faces.push(prev,prev+d,b)
          if(j<5)faces.push(prev+d,b+d,b)
        }
        prev=b
      }
      return
    }
    const base=point(p,scale(c,.51),0,0)
    const mid=at(p,a,len*.49,len*(slope*.49+.094))
    point(mid,scale(c,1.12),.49,0)
    point(at(p,a,len,len*slope),scale(c,1.04),1,0)
    for(const sign of [-1,1]){
      const head=a+sign*PI*.5,d=w*cos(roll),y=w*(sign*sin(roll)+.16)
      const l=point(at(at(p,a,len*.26,len*(slope*.26+.053)),head,d*.83,y*.86),scale(c,.78+.13*sign),.26,sign)
      const r=point(at(at(p,a,len*.66,len*(slope*.66+.043)),head,d*.96,y),scale(c,.96+.13*sign),.66,sign)
      faces.push(base,l,base+1,l,r,base+1,base+1,r,base+2)
    }
  }
  if(kind==='grass'){
    const a=TAU*rnd()
    for(let i=0;i<34;i++){
      const dir=a+i*2.39,bend=.45+rnd()*.84,lean=.18+rnd()*.51
      const origin=at([0,-.013,0],dir,rnd()*.069,0)
      const l=.145+rnd()*.243,w=.0011+rnd()*.0015
      const tone=rnd()>.81?[.55,.455,.254]:[.276+.13*rnd(),.38+.14*rnd(),.116]
      const k=pos.length/3
      for(let j=0;j<=3;j++){
        if(far&&j===1)continue
        const t=j/3,h=l*t*(1.18-bend*.86*t)
        const p=at(at(origin,dir+.13*t,l*(.14*t+lean*t*t),h),a,l*.16*t*t,0)
        const c=scale(tone,.64+.63*t)
        point(at(p,dir+1.57,w*(1-t),0),c)
        if(j<3)point(at(p,dir-1.57,w*(1-t),w*.46),scale(c,.71))
        if(j){const b=k+(far?j-1:j)*2;faces.push(b-2,b-1,b);if(j<3)faces.push(b-1,b+1,b)}
      }
    }
  }else{
    const tall=kind==='sapling'
    const foot=[0,-.022,0],head=at(foot,TAU*rnd(),tall?.17:.036,tall?1.35:.07)
    twig(foot,head,tall?.014:.006,.002)
    const n=tall?16:5
    for(let i=0;i<n;i++){
      const u=i/n,angle=i*2.4+rnd()*.76
      const base=tall?lerp(foot,head,.22+u*.71):head
      const span=tall?(.25+.49*rnd())*(1.-u*.53):.052+.161*rnd()
      const h=tall?.12+.25*rnd():.123+.19*rnd()
      const mid=at(base,angle,span*.68,.40*h),tip=at(mid,angle-.34+.64*rnd(),span*.32,.60*h)
      twig(base,mid,tall?.005:.0028,tall?.003:.0019)
      twig(mid,tip,tall?.003:.0019,.00085)
      const count=tall?10:7
      for(let j=0;j<count;j++){
        const t=.14+j*.85/(count-1),side=j%2?1:-1
        const stalk=t<.44?lerp(base,mid,t/.44):lerp(mid,tip,(t-.44)/.56)
        const d=angle+side*(.57+rnd()*.94)
        const green=tall?[.286,.409,.132]:[.237,.356,.128]
        const c=scale(rnd()<.034?[.487,.306,.102]:green,(.67+.55*rnd())*(.73+.37*t))
        const len=(tall?.102:.052)*(.74+.56*rnd())
        leaf(stalk,d,len,-.55+t*.54+.59*rnd(),c)
        if(tall&&j%3===0){
          const end=at(stalk,d,len*1.03,len*.21)
          twig(stalk,end,.0019,.00068)
          leaf(end,d-.44,len*.84,-.32+rnd()*.53,c)
          leaf(end,d+.67,len*.88,-.39+rnd()*.57,c)
        }
      }
    }
  }
  const geo=new T.BufferGeometry()
  if(kind==='grass'&&!far){
    // The distant blade omits the second pair of vertices. Ease just that
    // pair onto the chord between its neighbours before the LOD handover.
    const collapse=new Float32Array(pos.length)
    for(let i=6;i<pos.length;i+=7*3)for(let k=i;k<i+6;k++)
      collapse[k]=(pos[k-6]+pos[k+6])*.5-pos[k]
    geo.setAttribute('collapse',new T.BufferAttribute(collapse,3))
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('tone',new T.Float32BufferAttribute(color,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(faces);geo.computeBoundingSphere()
  return geo
}

export function material(uniforms,near,far,kind,low=false){
  return new T.ShaderMaterial({side:T.DoubleSide,defines:{[kind.toUpperCase()]:1,LOW_DETAIL:low?1:0},uniforms:{...uniforms,range:{value:new T.Vector2(near,far)}},
    vertexShader:`
    uniform vec3 focusEye,pressLeft,pressRight;
    uniform vec2 range;
    flat varying vec2 fadeLOD;
    ${!low&&uniforms.soilMap?soilSampling:''}
    ${partGrass}
    uniform float time,windStrength;
    attribute vec3 tone;
    #if defined(GRASS) && LOW_DETAIL == 0
      uniform bool steady;
      attribute vec3 collapse;
    #endif
    varying vec3 wp,albedo;
    varying vec2 tex;
    void main(){
      vec3 root=instanceMatrix[3].xyz;
      ${!low&&uniforms.soilMap?'root.y+=soilLift(root.xz);':''}
      float dist=distance(root.xz,focusEye.xz);
      fadeLOD=vec2(smoothstep(range.x-1.5,range.x+1.5,dist),smoothstep(.76*range.y,range.y,dist));
      vec3 blade=position;
      #if defined(GRASS) && LOW_DETAIL == 0
        if(steady)blade+=collapse*smoothstep(range.x-1.5,range.x+.2,dist);
      #endif
      vec3 tip=mat3(instanceMatrix)*blade;
      float phase=time*1.43+root.x*.94+root.z*.49;
      #ifdef SAPLING
        // Every attachment on the single-segment stem must undergo the
        // same shear as its endpoints. Varying the phase or clipping the
        // amplitude by vertex height would pull branches off the stem.
        float gust=sin(phase)+.31*cos(3.1*time+root.z*2.);
        vec2 lean=vec2(.033,.014)*(.16*gust+windStrength*(1.55+1.16*gust));
        vec2 away=root.xz-focusEye.xz;
        float d=length(away);
        float extent=length(instanceMatrix[0].xyz);
        float contact=1.-smoothstep(.15,.43+.39*extent,d);
        lean+=away*inversesqrt(dot(away,away)+.008)*(.39*contact);
        tip.xz+=lean*(tip.y+.022*length(instanceMatrix[1].xyz));
      #else
        float gust=sin(phase)+.31*cos(3.1*time+tip.y*5.+root.z*2.);
        tip.xz+=vec2(.036,.015)*clamp(tip.y,0.,1.4)*(.16*gust+windStrength*(1.87+1.24*gust));
      #endif
      wp=root+tip;
      partGrass(wp,root);
      float distanceToGlove=min(distance(wp,pressLeft),distance(wp,pressRight));
      wp.y-=max(.0,wp.y-root.y)*.87*(1.-smoothstep(.046,.145,distanceToGlove));
      albedo=tone*instanceColor;
      tex=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }`,
    fragmentShader:lighting+lodMask+`
    flat varying vec2 fadeLOD;
    varying vec3 wp,albedo;
    varying vec2 tex;
    void main(){
      float coverage=maskLOD(fadeLOD);
      vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
      if(n.y<0.)n=-n;
      float ambient=texture2D(shade,wp.xz*(1./144.)+.5).r;
      vec3 pigment=albedo;
      if(tex.x>0.){
        float v=abs(tex.y);
        float vein=(1.-smoothstep(.0,.041,v))*.29;
        vein+=pow(max(0.,cos(tex.x*38.-v*7.)),18.)*.047;
        float mottling=texture2D(noiseMap,tex*.095).r;
        pigment*=.90+.19*mottling+vein;
        if(v>.94+.065*mottling)discard;
      }
      vec3 c=lambert(pigment,n,sunAt(wp,n)*.73,.54+.46*sqrt(ambient),.68);
      #if defined(GRASS) && !defined(MODEL_STUDIO)
        coverage=min(coverage,1.-smoothstep(.65,3.,distance(wp,cameraPosition)));
      #endif
      gl_FragColor=vec4(pow(max(vec3(.0),exposed(c,wp)),vec3(2.2)),coverage);
      #include <colorspace_fragment>
    }`})
}

// Keep the seeded grass, foliage variants and ant habitat intact. The
// colony plan supplies final positions after insect sites are known.
export function thicketSeeds(world,cover){
  const rnd=random(world.seed^0x37a881),bands=[]
  const autumn=Math.max(0,(world.month-8)/3)
  const {add,near}=footprints()
  for(const p of world.trees)add(p.x,p.z,p.r)
  for(const p of world.rocks)add(p.x,p.z,p.r)
  for(const f of world.finds)add(f.x,f.z,.14+f.scale*.088)
  function band(kind,low,high){
    const entries=Array.from({length:3},()=>[])
    function add(x,z,size,warm){
      cover?.plant(x,z,size*(kind==='grass'?.067:.19))
      const az=rnd()*TAU,aspect=.85+.29*rnd()
      const c=new T.Color(1+warm*.72,1-warm*.21,.98-warm*.25).multiplyScalar(.84+.42*rnd())
      const variant={az,aspect,c}
      const list=entries[floor(rnd()*entries.length)]
      list.push(kind==='grass'?plant(variant,{x,z,s:size}):variant)
    }
    bands.push({kind,entries,low,high})
    return add
  }
  const tree=band('sapling',14,54),bush=band('bilberry',9,23),tuft=band('grass',7,17)
  function patch(X,Z,n,r,s,isGrass){
    const warm=autumn*rnd()**3+(rnd()-.5)*.24
    for(let i=0;i<n;i++){
      const a=rnd()*TAU,d=rnd()**.59*r,x=X+d*cos(a),z=Z+d*sin(a)
      const size=s*(.47+.77*rnd())*(1.-.26*d/r)
      if(pathDist(x,z)<(isGrass?.49:.69)||near(x,z,(isGrass?.05:.18)*size))continue
      if(isGrass)tuft(x,z,size,warm)
      else bush(x,z,size,warm)
    }
  }
  const reach=radius+16,sites=Math.round(1310*(reach/40.5)**2)
  for(let i=0;i<sites;i++){
    const X=(rnd()*2-1)*reach,Z=(rnd()*2-1)*reach
    if(X*X+Z*Z>reach*reach)continue
    const site=area(X,Z),dark=site==='buk'||site==='dub',edge=clearing(X,Z)<8
    const young=nursery(X,Z)
    const lush=.47*sin(X*.73+Z*.22)+.38*cos(Z*.83-X*.36)+moisture(X,Z)*.37+.29*young
    if(i<sites*(.455+.14*young)&&!edge&&(!dark||rnd()<.17)&&lush>-.11){
      patch(X,Z,12+floor(13*rnd()),.57+rnd()*.97,.85+.48*rnd(),false)
    }else if(lush>.17||edge||pathDist(X,Z)<1.6){
      patch(X,Z,6+floor(rnd()*12),.52+rnd()*1.25,.84+.87*rnd(),true)
    }
    if(i>sites*(.56+.12*young)||edge||(!dark&&rnd()<.51-.22*young))continue
    // Groups of slender broadleaf volunteers between the young spruces.
    // Keep an irregular corridor at path edges, even in the thicker stands.
    for(let j=0,n=1+rnd()*4+young;j<n;j++){
      const x=X+3.1*(rnd()-.5),z=Z+3.1*(rnd()-.5),s=.39+(1.89+.21*young)*rnd()**1.65
      if(pathDist(x,z)<.69+.45*s||near(x,z,s*.34)||(x-start.x)**2+(z-start.z)**2<12||(x-sign.x)**2+(z-sign.z)**2<2)continue
      tree(x,z,s,(.13+rnd())*autumn);add(x,z,.085*s)
    }
  }
  for(const [x,z,r,s] of [[-.19,21.92,.58,.79],[-1.95,23.68,.74,.92],[3.16,22.3,.91,1.28],[.29,19.5,1.1,1.26],[-3.4,20.7,1.24,1.17]]){
    patch(x,z,17,r,s,false);patch(x,z,12,r*1.45,s*1.18,true)
  }
  for(const band of bands)band.seeds=band.entries.map(()=>floor(rnd()*999999))
  return bands
}

function plant({az,aspect,c},{x,z,s}){
  const base=new T.Matrix4().makeRotationY(az)
  base.scale(new T.Vector3(s,s*aspect,s))
  base.setPosition(x,elevation(x,z)-.009,z)
  return {x,z,base,c,scale:s*Math.max(1,aspect)}
}

export function thicket(scene,world,shade,uniforms,bands=thicketSeeds(world),plan=regrowth(world,[],[])){
  const sections=[]
  for(const {kind,entries,seeds,low,high} of bands){
    const mats=[false,true].map(far=>material(uniforms,low,high,kind,far))
    const tall=kind==='sapling'
    const groups=kind==='grass'?entries:distribute(entries,tall?plan.saplings:plan.bilberries,(variant,p)=>{
      shade.shadow(p.x,p.z,p.s*(tall?.61:.29),tall?.48:.36)
      return plant(variant,p)
    })
    for(const [index,plants] of groups.entries()){
      const seed=seeds[index]
      for(const far of [false,true]){
        const mesh=new T.InstancedMesh(shoots(kind,seed,far),mats[+far],plants.length)
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.frustumCulled=false;scene.add(mesh)
        // Cover the full blend and the half-metre CPU update margin.
        const bound=mesh.geometry.boundingSphere,extent=1.15*(bound.center.length()+bound.radius)
        sections.push({mesh,plants,extent,min2:far?(low-2.1)**2:0,max2:(far?high+.6:low+2.1)**2})
      }
    }
  }
  let x=Infinity,z=Infinity,yaw=Infinity,lastView
  return {
    move(p,all=false,visible=null){
      if(!all&&lastView===visible&&(x-p.x)**2+(z-p.z)**2<.24&&Math.abs(yaw-p.yaw)<.19)return
      lastView=visible
      x=p.x;z=p.z;yaw=p.yaw??0
      const dx=sin(yaw),dz=-cos(yaw)
      for(const {mesh,plants,extent,min2,max2} of sections){
        let n=0
        for(const f of plants){
          const a=f.x-x,b=f.z-z,d2=a*a+b*b
          if(!all&&(d2<min2||d2>max2||a*dx+b*dz< -3.2-.22*Math.sqrt(d2)))continue
          if(!all&&visible&&d2>4&&!visible(f.x,f.base.elements[13],f.z,f.scale*extent+.15))continue
          mesh.setMatrixAt(n,f.base);mesh.setColorAt(n++,f.c)
        }
        mesh.count=n;mesh.visible=n>0
        if(n)for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
          attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);attr.needsUpdate=true
        }
      }
      if(all)x=Infinity
    },
    dispose(){for(const {mesh} of sections)mesh.dispose()}
  }
}
