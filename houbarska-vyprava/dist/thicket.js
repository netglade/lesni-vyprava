import {soilSampling,floorSampling} from './soil-sampling.js'
import {distribute,regrowth} from './regrowth.js'
import {partGrass,footprints} from './groundcover.js'
import * as T from './vendor/three.module.min.js'
import {random,moisture,pathDist,clearing,elevation,area,start,sign,nursery,radius,placementScale} from './ecology.js'
import {lighting} from './light.js'
import {lodMask} from './vegetation-lod.js'

const {cos,sin,PI,floor}=Math,TAU=2*PI
const at=(p,a,r,h)=>[p[0]+r*cos(a),p[1]+h,p[2]+r*sin(a)]
const lerp=(p,q,t)=>p.map((x,i)=>x+t*(q[i]-x))
const scale=(c,k)=>c.map(x=>x*k)

function youngBroadleaf(rnd,twig,leaf){
  const az=TAU*rnd(),sign=rnd()<.5?-1:1,lean=.115+.212*rnd()
  const foot=[0,-.022,0],stem=[foot],height=1.38,offset=.149+.101*rnd()
  // The topmost growth turns upward after reaching into a gap.
  const segments=7,radius=k=>.0023+.014*(1-k/segments)**1.37
  for(let i=1;i<=segments;i++){
    const t=i/segments,bend=.054*sin(5*t)*sign
    const p=at(foot,az,lean*t**1.4,height*t)
    const q=at(p,az+PI*.5,bend+.026*(rnd()-.5),0)
    twig(stem[i-1],q,radius(i-1),radius(i))
    stem.push(q)
  }
  // Attach each fork to a segment of the bent stem.
  function onStem(t){
    const k=Math.min(segments-1,floor(segments*t))
    return lerp(stem[k],stem[k+1],segments*t-k)
  }
  function leafSpray(base,tip,a,count,light,length,pitch){
    const hand=rnd()<.5?1:-1
    for(let j=0;j<count;j++){
      const t=.08+.905*(j+.21*rnd())/(count-.71)
      const node=lerp(base,tip,t)
      const side=j%2?hand:-hand
      const d=a+side*(1.25-.41*t+(rnd()-.5)*.51)
      const len=length*(.77+.39*rnd())*(.78+.25*sin(PI*t))
      const c=scale(rnd()<.022?[.478,.323,.105]:[.246+.078*t,.402+.051*t,.121],light*(.74+.37*rnd())*(.89+.16*t))
      leaf(node,d,len,pitch-.52+.59*t+.73*(rnd()-.5),c)
    }
    leaf(tip,a+.2*rnd(),length*(.65+.24*rnd()),pitch+.11,[.335*light,.488*light,.14*light])
  }
  const count=10+floor(3*rnd()),bias=.18+.19*rnd()
  let a=az+1.1
  for(let i=0;i<count;i++){
    const t=(i+.76*rnd())/count
    const u=offset+(.886-offset)*t
    a+=sign*(2.41+(rnd()-.5)*1.24)
    const span=(.325+.197*rnd())*(.84+.37*sin(PI*t)-.49*t*t)*(1+bias*cos(a-az))
    const h=span*(.135+.348*rnd()+.48*t*t)
    const base=onStem(u),turn=(rnd()-.5)*.95
    const knee=at(base,a,span*.362,h*.37-.017)
    const bend=at(knee,a+turn,span*.363,h*.26)
    const end=at(bend,a+turn*.55,span*.275,h*.37+.017)
    const r=.0049-.0022*t
    twig(base,knee,r,r*.75);twig(knee,bend,r*.75,.0022);twig(bend,end,.0022,.00052)
    const gain=.76+.25*t+.104*rnd(),len=.103+.035*rnd()
    leafSpray(knee,bend,a+turn,3,gain,len,.005)
    leafSpray(bend,end,a+turn*.55,4,gain+.07,len,.17)
    const side=rnd()<.5?-1:1
    for(const s of [-1,1]){
      const v=side===s?.42+.36*rnd():1.23+.46*rnd()
      const p=v<1?lerp(base,knee,v):lerp(knee,bend,v-1)
      const d=a+s*(.73+.61*rnd())+turn*.42
      const l=span*(.34+.31*rnd())
      const q=at(p,d,l,l*(.012+.54*rnd())-.018)
      twig(p,q,.0021,.00058)
      leafSpray(p,q,d,l>.226?6:4,gain,len*.97,.06)
    }
  }
  // A series of smaller leaves follows the last kink in the leader.
  leafSpray(stem[segments-1],stem[segments],az,6,1.08,.099,.46)
  for(const s of [-1,1]){
    const p=onStem(.89+.054*rnd()),a=az+s*(.92+.83*rnd())
    const q=at(p,a,.11+.049*rnd(),.118+.064*rnd())
    twig(p,q,.002,.00068);leafSpray(p,q,a,5,1.03,.099,.37)
  }
  // Short, lower shoots break up the intervals between long limbs.
  const short=17-count
  for(let i=0;i<short;i++){
    const u=offset+.056+.61*(i+.33*rnd())/short
    const d=az+1.83+i*2.39+.72*rnd()
    const p=onStem(u),q=at(p,d,.113+.102*rnd(),.035+.115*rnd())
    twig(p,q,.0024,.00064)
    leafSpray(p,q,d,4,.86+.18*u,.092+.018*rnd(),-.04)
  }
}

// Template sizes are in metres. Blueberry twigs, young deciduous leaders and
// arching tufts all have a dark base, a ridge and a distinct tip silhouette.
export function shoots(kind,seed,far=false,month=8){
  const rnd=random(seed),pos=[],color=[],uv=[],faces=[]
  const buds=[],bases=[]
  let shootTip,shootBase
  function point(p,c,u=-1,v=0){
    if(shootTip){buds.push(...shootTip);bases.push(...shootBase)}
    pos.push(...p);color.push(...c);uv.push(u,v);return pos.length/3-1
  }
  function twig(p,q,r,s){
    if(far&&r<.002)return
    const base=pos.length/3
    const axis=new T.Vector3(q[0]-p[0],q[1]-p[1],q[2]-p[2]).normalize()
    // Distant twig tips need only a tapered triangle between the same nodes.
    if(far&&kind==='sapling'&&r<=.00325){
      const cross=new T.Vector3(-axis.z,0,axis.x).normalize().multiplyScalar(1.28*r)
      const tone=[.229,.177,.09]
      point([p[0]-cross.x,p[1],p[2]-cross.z],tone)
      point([p[0]+cross.x,p[1],p[2]+cross.z],tone)
      point(q,tone)
      faces.push(base,base+1,base+2)
      return
    }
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
  const droop=kind==='sapling'?.057:0
  const shed=month===11?.64:month===10?.16:month===9?.08:0
  function leaf(p,a,len,slope,c){
    const w=len*(.235+.118*rnd()),roll=(rnd()-.5)*1.21
    // Both detail levels drop the same blades without moving the next twig.
    if(shed&&Math.abs(sin(p[0]*332.72+p[1]*81.3+p[2]*128.1+a)*1793)%1<shed)return
    if(far){
      // Consume the same two random draws as the full leaf. The kite shares
      // its stalk, tip, direction and roll with the folded blade.
      const k=point(p,scale(c,.64),0,0)
      const mid=at(p,a,len*.46,len*(slope*.46+.096))
      for(const side of [-1,1])
        point(at(mid,a+side*PI*.5,w*1.14*cos(roll),w*(side*sin(roll)-.15)),scale(c,.89+side*.08),.46,side)
      point(at(p,a,len,len*(slope-droop)),scale(c,1.04),1,0)
      faces.push(k,k+1,k+2,k+1,k+3,k+2)
      return
    }
    if(kind==='sapling'){
      let prev
      for(let j=0;j<=5;j++){
        const t=j/5,arch=sin(PI*t),r=w*arch**.76*(1.09-.13*t)*(.965+.047*cos(t*16+a))
        const q=at(p,a,len*t,len*(slope*t+.124*arch-droop*t*t))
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
  }else if(kind==='sapling'){
    youngBroadleaf(rnd,twig,leaf)
  }else{
    const foot=[0,-.022,0],head=at(foot,TAU*rnd(),.036,.07)
    if(!far)shootBase=shootTip=head
    twig(foot,head,.006,.002)
    for(let i=0;i<5;i++){
      const angle=i*2.4+rnd()*.76,span=.052+.161*rnd(),h=.123+.19*rnd()
      const mid=at(head,angle,span*.68,.40*h),tip=at(mid,angle-.34+.64*rnd(),span*.32,.60*h)
      // The entire shoot, including both sides of each leaf, shares its two endpoints.
      if(!far)shootTip=tip
      twig(head,mid,.0028,.0019)
      twig(mid,tip,.0019,.00085)
      for(let j=0;j<7;j++){
        const t=.14+j*.85/6,side=j%2?1:-1
        const stalk=t<.44?lerp(head,mid,t/.44):lerp(mid,tip,(t-.44)/.56)
        const d=angle+side*(.57+rnd()*.94)
        const c=scale(rnd()<.034?[.487,.306,.102]:[.237,.356,.128],(.67+.55*rnd())*(.73+.37*t))
        const len=.052*(.74+.56*rnd())
        leaf(stalk,d,len,-.55+t*.54+.59*rnd(),c)
      }
    }
  }
  const geo=new T.BufferGeometry()
  if(buds.length){
    geo.setAttribute('shootTip',new T.Float32BufferAttribute(buds,3))
    geo.setAttribute('shootBase',new T.Float32BufferAttribute(bases,3))
  }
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
  const followSoil=uniforms.soilGrid&&uniforms.soilMap
  return new T.ShaderMaterial({side:T.DoubleSide,defines:{[kind.toUpperCase()]:1,LOW_DETAIL:low?1:0},uniforms:{...uniforms,range:{value:new T.Vector2(near,far)}},
    vertexShader:`
    uniform vec3 focusEye;
    uniform vec2 range;
    flat varying vec2 fadeLOD;
    ${uniforms.soilMap?soilSampling:''}
    ${partGrass}
    #if defined(BILBERRY) && LOW_DETAIL == 0
      ${followSoil?floorSampling:''}
      attribute vec3 shootTip,shootBase;
      void partBush(inout vec3 p,vec3 root){
        if(reach.w<=0.||distance(root.xz,reach.xz)>1.2)return;
        vec2 dir=towardPlayer();
        vec3 bud=root+mat3(instanceMatrix)*shootTip;
        vec3 stem=root+mat3(instanceMatrix)*shootBase;
        // A glove can pass through the middle of a shoot while its tip
        // is clear. Share the result across both twigs and all their leaves.
        float base=plantPressure(stem,root,dir);
        float branch=max(base,plantOpening(bud,stem,dir));
        float margin=.038*length(instanceMatrix[0].xyz);
        branch=max(branch,toolPressure(mix(stem,bud,.32),margin));
        branch=max(branch,toolPressure(mix(stem,bud,.68),margin));
        branch=max(branch,toolPressure(bud,margin));
        float joint=stem.y-root.y;
        float h=max(.0,p.y-root.y);
        float bend=(min(h,joint)*base+max(.0,h-joint)*branch)*smoothstep(.0,.93,reach.w);
        if(bend<=0.)return;
        // Front shoots fold towards the player. A shoot touched behind
        // the stem leans away from the cuff rather than across the blade.
        vec2 side=vec2(-dir.y,dir.x),offset=root.xz-reach.xz;
        float front=smoothstep(-.085,.085,dot(offset,dir));
        vec2 outward=side*sign(dot(offset,side));
        p.xz+=bend*mix(.24*outward-.92*dir,.72*outward+.59*dir,front);
        p.y-=bend*mix(.68,.98,front);
        ${followSoil?`
        // Follow the slope under the free end, keeping the root anchored.
        float ground=floorHeight(p.xz)+soilLift(p.xz);
        p.y+=(ground-root.y)*smoothstep(.0,.07,bend);`:''}
      }
    #endif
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
      ${uniforms.soilMap?'root.y+=soilLift(root.xz);':''}
      float dist=distance(root.xz,focusEye.xz);
      fadeLOD=vec2(smoothstep(range.x-1.5,range.x+1.5,dist),smoothstep(.76*range.y,range.y,dist));
      vec3 blade=position;
      #if defined(GRASS) && LOW_DETAIL == 0
        if(steady)blade+=collapse*smoothstep(range.x-1.5,range.x+.2,dist);
      #endif
      vec3 tip=mat3(instanceMatrix)*blade;
      float phase=time*1.43+root.x*.94+root.z*.49;
      #ifdef SAPLING
        // Every attachment along the curved stem must undergo the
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
      #if defined(BILBERRY) && LOW_DETAIL == 0
        partBush(wp,root);
      #else
        partGrass(wp,root);
      #endif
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
        if(forestMonth>=9.){
          float senescence=smoothstep(.57,1.29,albedo.r/max(.01,albedo.g));
          float leafPatch=noise2(wp.xz*.64+wp.y*.29);
          float lightness=dot(albedo,vec3(.34,.55,.11));
          vec3 hue=mix(vec3(1.53,1.05,.34),vec3(1.57,.51,.19),senescence);
          float heat=forestMonth==11.?.90:smoothstep(.19,.85,leafPatch+.44*senescence);
          pigment=mix(albedo,hue*lightness*(forestMonth==11.?.90:1.10),heat);
          if(forestMonth==9.){
            float progress=.57+.44*(leafPatch-.5);
            pigment=mix(albedo*vec3(1.14,1.01,.92),pigment,progress);
          }
        }else if(summer()){
          pigment*=forestMonth==6.?vec3(1.14,1.13,.97):forestMonth==7.?vec3(.89,.96,.96):vec3(1.14,1.01,.92);
        }
        float vein=(1.-smoothstep(.0,.041,v))*.29;
        vein+=pow(max(0.,cos(tex.x*38.-v*7.)),18.)*.047;
        float mottling=texture2D(noiseMap,tex*.095).r;
        pigment*=.90+.19*mottling+vein;
        if(v>.94+.065*mottling)discard;
      }
      #ifdef GRASS
        if(forestMonth==6.)pigment*=vec3(1.03,1.17,1.);
        if(forestMonth==7.)pigment*=vec3(.925,.99,.94);
        if(forestMonth==8.)pigment*=vec3(1.53,1.03,1.01);
        if(forestMonth==9.)pigment*=mix(vec3(1.53,1.03,1.01),vec3(1.26,.87,.79),.5);
        if(forestMonth==10.)pigment*=vec3(1.26,.87,.79);
        if(forestMonth==11.)pigment*=vec3(1.22,.91,.72);
      #endif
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
  for(const f of world.finds)add(f.x,f.z,.14+placementScale(f)*.088)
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
    // Bake one silhouette per plant, using the simpler leaves and blades.
    mats[1].userData.sunCaster='SOLID'
    mats[1].userData.groundCasterOnly=true
    const tall=kind==='sapling'
    const groups=kind==='grass'?entries:distribute(entries,tall?plan.saplings:plan.bilberries,(variant,p)=>{
      shade.shadow(p.x,p.z,p.s*(tall?.61:.29),tall?.48:.36)
      return plant(variant,p)
    })
    for(const [index,plants] of groups.entries()){
      const seed=seeds[index]
      for(const far of [false,true]){
        const mesh=new T.InstancedMesh(shoots(kind,seed,far,world.month),mats[+far],plants.length)
        // The first sun pass precedes move(), which later reuses this buffer
        // for the subset in view. No second set of shadow instances is needed.
        if(far)for(let i=0;i<plants.length;i++)mesh.setMatrixAt(i,plants[i].base)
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
