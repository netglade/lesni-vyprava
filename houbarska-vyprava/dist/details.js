import {soilSampling} from './soil-sampling.js'
import {distribute} from './regrowth.js'
import {texturePath} from './mobile.js'
import {footRadius} from './mushrooms.js'
import {partGrass,footprints,coverCells} from './groundcover.js'
import * as T from './vendor/three.module.min.js'
import {random,moisture,pathDist,clearing,opening,elevation,distance,glen,radius,sign,terrainSurface} from './ecology.js'
import {lighting,mossCover} from './light.js'
import {rainReflection} from './rain.js'
import {woodAge,weathering} from './deadwood.js'
import {lodCoverage} from './vegetation-lod.js'
const {cos,sin,floor,max}=Math
const TAU=Math.PI*2
const living=['fern','sprigs','grass','sorrel']
export const barkScans=['finebark','ridged','flakes','firskin']
const names=['tramy','block','oldoak','stump','fallen','timber','twig',...living,'needles','trail','litter','oak','babocka',...barkScans]
const cutouts=living
const normalMaps=['tramy','fern','block','oldoak','stump','fallen','timber','needles','trail',...barkScans]
let assets
export function scans(){
  if(!assets)assets=load().catch(e=>{assets=null;throw e})
  return assets
}
async function load(){
  const loader=new T.TextureLoader(),data=new T.FileLoader().setResponseType('arraybuffer')
  const maps={}
  const binary=data.loadAsync('./art/les.bin')
  await Promise.all([...names,...cutouts.map(n=>n+'-a'),...normalMaps.map(n=>n+'-n')].map(async name=>{
    const t=await loader.loadAsync(texturePath(name+'.webp'))
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
    maps[name]=t
  }))
  return {maps,models:readModels(await binary)}
}
export function readModels(file){
  const models={}
  const length=new Uint32Array(file,0,1)[0], start=(length+7)&~3
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(file,4,length)))
  function geometry(m){
    const g=new T.BufferGeometry()
    const base=new T.InterleavedBuffer(new Float32Array(file,start+m.vo,m.count*8),8)
    for(const [name,n,k] of [['position',3,0],['normal',3,3],['uv',2,6]])g.setAttribute(name,new T.InterleavedBufferAttribute(base,n,k))
    g.setIndex(new T.BufferAttribute(new Uint16Array(file,start+m.io,m.length),1))
    g.computeBoundingBox();g.computeBoundingSphere()
    return g
  }
  for(const [name,list] of Object.entries(meta))models[name]=list.map(m=>({near:geometry(m),far:m.far?geometry(m.far):null}))
  return models
}

export function material(key,uniforms,maps,localWetness=false){
  const plant=living.includes(key),bump=normalMaps.includes(key)
  const defines={}
  if(localWetness)defines.LOCAL_WETNESS=1
  if(key==='block')defines.ROCK=1
  if(plant)defines.PLANT=1
  else if(uniforms.soilGrid)defines.FLOOR_CONTACT=1
  if(key==='fern')defines.FERN=1
  if(key==='twig')defines.TWIG=1
  if(bump)defines.BUMP=1
  if(key==='sprigs')defines.MOSS=1
  if(key==='sorrel')defines.SORREL=1
  if(key==='grass')defines.GRASS=1
  if(key==='fallen'||key==='timber')defines.LOG=1
  if(localWetness&&(defines.LOG||key==='oldoak'||key==='stump'))defines.DEADWOOD=1
  if(key==='timber')defines.HEAVY_LOG=1
  const mat=new T.ShaderMaterial({defines,side:T.DoubleSide,
    uniforms:{...uniforms,albedo:{value:maps[key]},alphaTex:{value:maps[key+'-a']},relief:{value:maps[key+'-n']},sapwood:{value:maps.tramy}},
    vertexShader:`
    varying vec3 wp,N;
    varying vec2 tex;
    varying vec3 variation;
    varying float h,humidity;
    #ifdef DEADWOOD
      varying vec3 localWood;
      varying float decay;
    #endif
    uniform float time,windStrength;
    uniform vec3 focusEye;
    #ifdef FLOOR_CONTACT
      uniform highp sampler2D soilGrid;
      varying float clearance;
      float floorHeight(vec2 p){
        vec2 q=clamp(p*6.+360.,vec2(0.),vec2(719.999));
        ivec2 i=ivec2(floor(q));
        vec2 f=fract(q);
        bool upper=f.x+f.y>1.;
        float corner=texelFetch(soilGrid,i+ivec2(upper?1:0),0).r;
        vec2 sides=vec2(texelFetch(soilGrid,i+ivec2(1,0),0).r,texelFetch(soilGrid,i+ivec2(0,1),0).r);
        return corner+dot(sides-corner,upper?1.-f.yx:f);
      }
    #endif
    #ifdef DETAIL_LOD
      uniform vec3 lodEye;
      uniform vec2 limits;
      flat varying vec2 fadeLOD;
    #endif
    ${uniforms.soilMap?soilSampling:''}
    ${partGrass}
    void main(){
      #ifdef MOSS
        // Thin out individual sprigs before sampling the ground. Each
        // surviving sprig stays at full size and at the same height.
        float rank=fract(dot(instanceMatrix[3].xz,vec2(73.281,94.161)));
        float fade=smoothstep(1.12,1.81,distance(instanceMatrix[3].xz,focusEye.xz));
        if(rank<fade){gl_Position=vec4(2.,2.,2.,1.);return;}
      #endif
      tex=uv; N=normalize(mat3(instanceMatrix)*normal);
      wp=(instanceMatrix*vec4(position,1.)).xyz;
      ${uniforms.soilMap&&(plant||key==='twig')?'float lift=soilLift(instanceMatrix[3].xz);wp.y+=lift;':''}
      h=position.y;
      #ifdef FLOOR_CONTACT
        clearance=wp.y-floorHeight(wp.xz)${uniforms.soilMap?'-soilLift(wp.xz)':''};
      #endif
      variation=instanceColor;
      #ifdef DETAIL_LOD
        // Both meshes use the same origin, even during the macro camera move.
        float d=distance(instanceMatrix[3].xz,lodEye.xy);
        float split=abs(limits.x);
        float t=lodEye.z>0.?step(split,d):smoothstep(split-.9,split+.9,d);
        fadeLOD=vec2(t,lodEye.z>0.?0.:smoothstep(limits.y-3.,limits.y-.4,d));
      #endif
      #ifdef LOCAL_WETNESS
        // Dead wood carries age in place of warmth. Both LODs share it.
        float warmth=instanceColor.g;
        #ifdef DEADWOOD
          decay=instanceColor.g;
          localWood=position;
          warmth=.075-.14*decay;
          N=normalize(mat3(instanceMatrix)*(normal/vec3(
            dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),
            dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),
            dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz))));
        #endif
        variation=instanceColor.r*vec3(1.+warmth,1.,1.-warmth);
        #ifdef MOSS
          variation=instanceColor.r*vec3(warmth,1.11,.95);
        #endif
        humidity=instanceColor.b;
      #endif
      #ifdef TWIG
        float sink=smoothstep(6.6,8.98,distance(instanceMatrix[3].xz,focusEye.xz));
        wp.y-=sink*(.12+max(.0,wp.y-instanceMatrix[3].y));
      #endif
      #if defined(PLANT) && !defined(MOSS)
        // Draw an outer margin of geometry. Visibility fades per vertex well
        // inside that margin, not when the CPU next refreshes the instance list.
        float viewDist=distance(instanceMatrix[3].xz,focusEye.xz);
        #ifdef SORREL
          float fade=smoothstep(5.4,8.2,viewDist);
        #elif defined(GRASS)
          float fade=smoothstep(8.5,11.4,viewDist);
        #else
          float fade=smoothstep(12.,17.3,viewDist);
        #endif
        #ifdef SORREL
          wp=mix(wp,instanceMatrix[3].xyz-vec3(0.,.005,0.),fade);
        #else
          wp.y-=fade*(max(.0,wp.y-instanceMatrix[3].y)+.063);
        #endif
      #endif
      #ifdef PLANT
        float sway=sin(time*1.72+wp.z*1.31+wp.x);
        wp.xz+=vec2(.106,.044)*h*h*(.16*sway+windStrength*(1.37+1.13*sway));
        vec3 root=instanceMatrix[3].xyz;
        ${uniforms.soilMap?'root.y+=lift;':''}
        partGrass(wp,root);
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }`,
    fragmentShader:lighting+rainReflection+lodCoverage+`
    varying vec3 wp,N,variation;
    varying vec2 tex;
    varying float h,humidity;
    #ifdef FLOOR_CONTACT
      varying float clearance;
    #endif
    uniform sampler2D albedo,alphaTex,relief,moss;
    ${weathering}
    #ifdef DETAIL_LOD
      uniform vec2 limits;
      flat varying vec2 fadeLOD;
    #endif
    void main(){
      #ifdef DETAIL_LOD
        // Complementary masks retain opaque depth without a second scene pass.
        float rank=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if((rank<fadeLOD.x)!=(limits.x<0.)||rank<fadeLOD.y)discard;
      #endif
      #ifdef PLANT
        float a=texture2D(alphaTex,tex).r;
        if(a<.37)discard;
      #endif
      vec3 n=normalize(N);
      #ifdef BUMP
        vec3 dx=dFdx(wp),dy=dFdy(wp);
        vec2 tx=dFdx(tex),ty=dFdy(tex);
        vec3 u=cross(dy,n),v=cross(n,dx);
        vec3 U=u*tx.x+v*ty.x,V=u*tx.y+v*ty.y;
        vec2 xy=texture2D(relief,tex).xy*2.-1.;
        n=normalize(n+(U*xy.x+V*xy.y)*inversesqrt(max(.0000000000000001,max(dot(U,U),dot(V,V))))*.79);
      #endif
      vec3 color=texture2D(albedo,tex).rgb*variation;
      float ao=texture2D(shade,wp.xz*(1./144.)+.5).r;
      float scatter=.0;
      #ifdef PLANT
        if(n.y<0.)n=-n;
        scatter=.58;
        color*=vec3(1.10,1.204,1.08);
        ao=mix(.59+.22*ao,1.07,smoothstep(.0,.26,h));
        #ifdef GRASS
          // Prevent narrow blades from turning black when a mip footprint
          // includes transparent texels around a photographed blade.
          color=max(color,vec3(.21,.255,.071)+vec3(.14,.143,.075)*smoothstep(.015,.16,h));
          ao=mix(.82*ao,1.,smoothstep(.0,.135,h));
        #endif
        #ifdef MOSS
          color=max(color,vec3(.21,.306,.06))*1.13;
          color*=.81+.21*smoothstep(.002,.021,h);
          ao=mix(.79*ao,1.,smoothstep(.0,.021,h));
        #endif
      #else
        ao=mix(.64+.36*ao,1.,smoothstep(.0,.24,h));
        #ifdef DEADWOOD
          float lichen=weather(color,n);
        #elif defined(LOG)
          float lichen=smoothstep(.42,.82,.59*n.y+.59*noise2(wp.xz*4.4)+.21*noise2(wp.xz*27.)-.28);
          color=mix(color,texture2D(moss,wp.xz*1.42).rgb*vec3(.82,.93,.74),lichen*.91);
        #endif
      #endif
      float direct=sunAt(wp,n);
      #ifdef FERN
        direct*=.72;
        color*=vec3(.95,.94,1.);
      #elif defined(GRASS)
        direct*=.82;
      #endif
      vec3 eye=normalize(cameraPosition-wp);
      #ifdef LOCAL_WETNESS
        // Keep the moisture pattern attached to moving blades via their UVs.
        #ifdef PLANT
          float patchiness=noise2(tex*9.+variation.rg*13.);
        #else
          vec2 grain=wp.xz+wp.y*vec2(.57,-.72);
          float patchiness=.66*noise2(grain*4.3)+.34*noise2(grain*24.);
        #endif
        float wet=smoothstep(.32,.73,humidity+.38*(patchiness-.5));
        float film=wet*smoothstep(.21,.76,patchiness+.18*n.y);
        #ifdef ROCK
          float roughness=mix(.78,.24,film);
          float stain=.22*wet+.16*film;
          float sheen=.21+1.12*film;
        #elif defined(MOSS)
          float tips=smoothstep(.008,.025,h);
          float roughness=.91-.19*film*tips;
          float stain=wet*(.21-.11*tips);
          float sheen=.27*film*tips;
        #elif defined(PLANT)
          float roughness=mix(.77,.31,film);
          float stain=.14*wet;
          float sheen=.17+.66*film;
          #ifdef GRASS
            sheen*=.42-.30*smoothstep(1.,5.,distance(wp,cameraPosition));
          #endif
        #else
          #ifdef DEADWOOD
            film*=1.-.91*lichen;
          #endif
          float roughness=mix(.84,.52,film);
          float stain=.17*wet+.11*film;
          float sheen=.17+.58*film;
        #endif
        #ifdef FLOOR_CONTACT
          // Break up the damp edge in world space. Keep the exposed top dry.
          vec2 bank=wp.xz+wp.y*vec2(.51,-.74);
          float detail=1.-smoothstep(3.,6.,distance(wp,cameraPosition));
          float edgeNoise=.52*noise2(bank*11.)+.31*noise2((wp.xy+wp.z*.43)*46.)+.17*noise2(wp.zy*183.);
          #ifdef TWIG
            float depth=.011;
          #else
            float depth=.056;
          #endif
          float contact=detail*(1.-smoothstep(.0,depth*(.27+1.7*edgeNoise),clearance));
          float growth=smoothstep(.33,.69,humidity)*smoothstep(.34,.67,edgeNoise);
          #if defined(LOG) && defined(DEADWOOD)
            growth*=logMoss();
          #endif
          vec3 weights=normalize(N);
          weights*=weights;
          vec3 velvet=texture2D(moss,wp.xz*.55).rgb*weights.y+
                      texture2D(moss,wp.xy*.62).rgb*weights.z+
                      texture2D(moss,wp.zy*.62).rgb*weights.x;
          color=mix(color,velvet*vec3(.78,.89,.73),contact*growth*.77);
          float grit=1.-smoothstep(.0,.012+.011*edgeNoise,clearance);
          #ifdef ROCK
            contact*=.825;
          #endif
          color*=1.-contact*(vec3(.29,.27,.25)+grit*vec3(.20,.22,.24));
          sheen*=1.-.86*contact;
        #endif
        color*=1.-stain*vec3(1.05,1.,.91);
        vec3 c=lambert(color,n,direct,ao,scatter)+sheen*rainReflection(n,eye,roughness,direct,ao);
      #else
        vec3 c=lambert(color,n,direct,ao,scatter);
        float rim=pow(max(0.,dot(n,normalize(sunVector+eye))),19.);
        c+=vec3(.041,.045,.028)*rim;
      #endif
      float coverage=1.;
      #if defined(GRASS) && !defined(MODEL_STUDIO)
        coverage=smoothstep(.37,.88,a)*(1.-.78*smoothstep(.7,3.8,distance(wp,cameraPosition)));
      #endif
      #ifdef DETAIL_LOD
        coverage=min(coverage,transitionCoverage(fadeLOD));
      #endif
      gl_FragColor=vec4(pow(max(vec3(.0),exposed(c,wp)),vec3(2.2)),coverage);
      #include <colorspace_fragment>
    }`})
  const groundCasterOnly=key==='grass'||key==='sorrel'
  if(!plant||key==='fern'||groundCasterOnly){
    mat.userData.sunCaster=plant?'NEEDLE':'SOLID'
    mat.userData.shadowMask=maps[key+'-a']
    mat.userData.groundCasterOnly=groundCasterOnly
  }
  return mat
}

const up=new T.Vector3(0,1,0),V=(x,y,z)=>new T.Vector3(x,y,z)
function tilt(x,z,span){
  return V(elevation(x-span,z)-elevation(x+span,z),2*span,elevation(x,z-span)-elevation(x,z+span)).normalize()
}
// Plan once, before the final mushroom positions are known. Attach the
// transforms to the renderer only after soil and root contacts are ready.
export function planLandscape(world,models,cover){
  const rnd=random(world.seed^982198),groups=new Map(),shadows=[],solids=[]
  const placed=footprints(),fruit=footprints(),ground=terrainSurface()
  for(const t of world.trees)placed.add(t.x,t.z,t.r*.91)
  for(const f of world.finds)fruit.add(f.x,f.z,0)
  const nearFind=fruit.near
  const edge=radius+9,coord=(max=edge)=>(2*rnd()-1)*max
  const attempts=(count,previous,next=edge)=>Math.round(count*(next/previous)**2)
  const obstacles=[],hosts=[],fernVariants=new Map()
  const cycle=(key)=>floor(rnd()*models[key].length)
  function put(key,x,z,s,az=rnd()*TAU,dy=0,index=cycle(key),tone=1,gain=1){
    if(key==='grass'){
      cover?.plant(x,z,s*.079)
      if(nearFind(x,z,.83))gain*=1-.67*opening(x,z)
    }
    if(key==='fern'){
      // Sample the original cover for insects without building a second set
      // of transforms. Preserve all draws shared with the grass below.
      cover?.plant(x,z,s*.33)
      if(!fernVariants.has(index))fernVariants.set(index,[])
      fernVariants.get(index).push({az,gain,t:tone*(.87+.22*rnd()),warm:(rnd()-.5)*.24})
      return
    }
    const id=key+'-'+index
    if(!groups.has(id))groups.set(id,{key,index,list:[]})
    const t=tone*(.87+.22*rnd()),warm=(rnd()-.5)*.24
    const entry=instance(key,x,z,s,az,dy,gain,t,warm)
    groups.get(id).list.push(entry)
    if(!living.includes(key))solids.push({key,x,z,mat:entry.mat,geometry:models[key][index].near})
    if(key==='timber'||key==='fallen'||key==='oldoak'||key==='stump'){
      const age=woodAge(world.seed,x,z)
      entry.c.g=age
      hosts.push({key,x,z,mat:entry.mat,geometry:models[key][index].near,s,age})
    }
  }
  function instance(key,x,z,s,az,dy,gain,t,warm){
    const q=new T.Quaternion().setFromUnitVectors(up,tilt(x,z,key==='timber'||key==='fallen'?1.04:.14))
    q.multiply(new T.Quaternion().setFromAxisAngle(up,az))
    const solid=!living.includes(key)
    const y=(solid?ground(x,z):elevation(x,z))+dy
    const mat=new T.Matrix4().compose(V(x,y,z),q,V(s,s*gain,s))
    return {x,z,mat,scale:s*max(1,gain),c:new T.Color().setRGB(t,warm,moisture(x,z))}
  }
  function free(x,z,r){
    return x*x+z*z<edge*edge&&pathDist(x,z)>=.69+r&&distance({x,z},sign)>=r+1&&
      !placed.near(x,z,r)&&!nearFind(x,z,r+.32)
  }
  for(const r of world.rocks){
    const index=cycle('block')
    const box=models.block[index].near.boundingBox
    const size=r.r*2.15/max(box.max.x-box.min.x,box.max.z-box.min.z)
    put('block',r.x,r.z,size,r.angle,-r.r*(.086+.043*moisture(r.x,r.z)),index,.98,.71+rnd()*.52)
    if(r.r>.28)placed.add(r.x,r.z,r.r)
  }
  // Place large pieces along a contour so neither cut end floats above a slope.
  function log(x,z,a,s,big){
    const span=(big?1.95:1.41)*s
    const pts=[]
    for(let i=-4;i<=4;i++){
      const d=span*i/4,X=x+cos(a)*d,Z=z-sin(a)*d
      if(!free(X,Z,big?.38:.23))return
      pts.push({x:X,z:Z,r:(big?.34:.145)*s})
    }
    const mid=elevation(x,z),rise=elevation(pts[8].x,pts[8].z)-elevation(pts[0].x,pts[0].z)
    if(pts.some((pt,i)=>Math.abs(elevation(pt.x,pt.z)-mid-(i-4)/8*rise)>.135))return
    put(big?'timber':'fallen',x,z,s,a,big?-.085:-.044,0,1)
    for(const p of pts){shadows.push([p.x,p.z,p.r*2.7,.50]);placed.add(p.x,p.z,p.r);if(big)obstacles.push(p)}
  }
  log(-1.68,18.86,.13,.94,true)
  log(-4.3,19.7,.37,1.08,true)
  log(4.01,21.03,-1.23,.81,false)
  for(let i=0,n=attempts(148,35,edge-1);i<n;i++){
    const x=coord(edge-1),z=coord(edge-1)
    if(clearing(x,z)>8.1)log(x,z,rnd()*TAU,.53+rnd()*.77,rnd()>.48)
  }
  for(let i=0,n=attempts(136,35,edge-1);i<n;i++){
    const x=i===0?-1.43:coord(edge-1),z=i===0?21.41:coord(edge-1)
    if(!free(x,z,.44)||clearing(x,z)<8.6)continue
    const s=i===0?1.23:.51+rnd()*.62
    put((i%2||i===0)?'oldoak':'stump',x,z,s,rnd()*TAU,-.032-.013*s,0,1)
    shadows.push([x,z,s*.84,.78]);placed.add(x,z,.26*s);obstacles.push({x,z,r:.23*s})
  }
  for(let i=0,n=attempts(1350,37);i<n;i++){
    const x=coord(),z=coord()
    if(pathDist(x,z)<.55||clearing(x,z)<7.8||x*x+z*z>edge*edge||nearFind(x,z,.26))continue
    put('twig',x,z,.24+rnd()*.53,rnd()*TAU,-.004,cycle('twig'),1.06)
  }
  // Fern variants and the historical insect cover.
  for(let i=0,n=attempts(634,37);i<n;i++){
    const X=coord(),Z=coord()
    if(X*X+Z*Z>edge*edge||clearing(X,Z)<8.5||moisture(X,Z)<.3)continue
    const count=1+floor(6*rnd()+3*glen(X,Z)),size=.47+.79*rnd()
    for(let j=0;j<count;j++){
      const a=rnd()*TAU,d=.14+rnd()*1.08,x=X+cos(a)*d,z=Z+sin(a)*d,s=size*(.41+.8*rnd())
      if(pathDist(x,z)<.68+.21*s||nearFind(x,z,.27+s*.36))continue
      put('fern',x,z,s,a,-.013,cycle('fern'),1.04,.8+.4*rnd())
    }
  }
  for(const [x,z,s] of [[-2,21.99,1.26],[-1.88,21.8,.92],[-2.8,22.03,1.13],[2.65,22.6,1.42],[-.34,21.5,1.17],[-1.92,22.66,.81],[.14,22.24,.63],[.21,21.74,.96],[-2.66,22.61,1.06],[-2.11,23.38,1.03],[-1.99,23.66,.74],[-1.51,23.92,.48]]){
    if(!nearFind(x,z,.57)&&pathDist(x,z)>.64)put('fern',x,z,s,.9+x*z,-.012,0,1.12)
  }
  for(let i=0,n=attempts(5800,38);i<n;i++){
    const X=coord(),Z=coord()
    if(X*X+Z*Z>edge*edge)continue
    const clear=clearing(X,Z)<8.91,road=pathDist(X,Z)
    const patch=sin(X*1.6+Z*.36)+cos(Z*1.24-X*.69)+.54*cos(X*3.+Z*2.)
    if(!clear&&road>1.3&&patch<.18)continue
    if(road<.44)continue
    const size=(.55+rnd()*.98)*(clear?1.46:1.04)
    for(let j=0;j<5;j++){
      const x=X+(rnd()-.5)*.72,z=Z+(rnd()-.5)*.72
      if(pathDist(x,z)<.42)continue
      let i=rnd()<.48?1+floor(3*rnd()):5+floor(6*rnd())
      if(nearFind(x,z,.12))continue
      if(nearFind(x,z,.28))i=7
      put('grass',x,z,size*(.37+.65*rnd()),rnd()*TAU,-.004,i,1.36,.71+.53*rnd())
    }
  }
  // A ragged sward along the footpaths. Some stands are tall with seed heads,
  // others are low flattened rosettes at the limit of foot traffic.
  const greens=random(world.seed^0x99a1ef)
  function sward(x,z,scale,n){
    for(let i=0;i<n;i++){
      const a=greens()*TAU,d=.35*greens(),X=x+cos(a)*d,Z=z+sin(a)*d
      if(pathDist(X,Z)<.39||nearFind(X,Z,.25))continue
      const high=greens()>.67,idx=high?1+floor(greens()*3):greens()>.5?0:4
      put('grass',X,Z,scale*(.52+.66*greens()),a,-.011,idx,1.43,.88+greens()*.29)
    }
    shadows.push([x,z,.29*scale,.24])
  }
  for(let i=0,n=attempts(11500,36.5);i<n;i++){
    const x=(2*greens()-1)*edge,z=(2*greens()-1)*edge,road=pathDist(x,z)
    if(road<.41||road>1.63||x*x+z*z>edge*edge)continue
    if(sin(x*1.6)+cos(2*z+x)+greens()*.81<-.4)continue
    sward(x,z,.73+greens()*.84,4+floor(5*greens()))
  }
  for(const [x,z,r] of [[-.83,23.53,.81],[-1.69,23.4,1.05],[-1.26,22.17,.77],[-.42,22.78,1.05],[.16,22.39,.88],[.64,21.81,1.19],[2.65,22.8,1.21],[.06,23.7,.82],[1.82,23.44,1.31]]){
    sward(x,z,r,14)
  }
  // Sorrel spreads across wet stands, including those without a find.
  const sorrel=random(world.seed^0x1556d)
  for(let i=0;i<7800;i++){
    const x=(sorrel()*2-1)*edge,z=(sorrel()*2-1)*edge
    if(x*x+z*z>edge*edge||mossCover(x,z,world.month,world.trees)<.48)continue
    for(let j=0;j<3;j++){
      const X=x+(sorrel()-.5)*.49,Z=z+(sorrel()-.5)*.49
      const scale=.41+sorrel()*.64,angle=sorrel()*TAU,index=floor(sorrel()*models.sorrel.length)
      if(!nearFind(X,Z,.104)&&pathDist(X,Z)>.61)put('sorrel',X,Z,scale,angle,0,index,1.16)
    }
  }
  return {groups,shadows,solids,instance,fernVariants,obstacles,hosts,occupied:placed}
}

export function landscape(scene,world,shade,uniforms,library,cover,duff){
  return mountLandscape(scene,world,shade,uniforms,library,planLandscape(world,library.models,cover),duff)
}

export function mountLandscape(scene,world,shade,uniforms,{models,maps},layout,duff){
  const {groups,shadows,solids,instance,fernVariants,obstacles,hosts,occupied}=layout
  const meshes=[],mats={}
  for(const args of shadows)shade.shadow(...args)
  for(const item of solids)duff?.addObstacle(item)
  mats.sprigs=material('sprigs',uniforms,maps,true)
  const limits={block:[13,31],oldoak:[14,30],stump:[14,30],fallen:[14,31],timber:[15,34],twig:[9.5,9.5],grass:[12,12],fern:[18,18],sorrel:[8.8,8.8]}
  const lodEye={value:new T.Vector3()}
  function batch(key,index,list){
    const src=models[key][index],mat=mats[key]??=material(key,uniforms,maps,true)
    const [range,far]=limits[key]
    function instantiate(geo,low,high){
      const surface=low===0?mat:(mats[key+'Far']??=material(key,uniforms,maps,true))
      if(src.far){
        surface.defines.DETAIL_LOD=1
        surface.uniforms.lodEye=lodEye
        surface.uniforms.limits={value:new T.Vector2(low===0?range:-range,far)}
      }
      const o=new T.InstancedMesh(geo,surface,list.length)
      o.instanceMatrix.setUsage(T.DynamicDrawUsage)
      o.setColorAt(0,new T.Color());o.frustumCulled=false
      o.userData.shared=true;scene.add(o)
      const bound=geo.boundingSphere
      const extent=living.includes(key)?bound.center.length()+bound.radius:0
      meshes.push({o,list,low:low*low,high:high*high,hasFar:!!src.far,extent})
    }
    // Keep both levels resident over the blend plus the .33 m update margin.
    const overlap=src.far?1.3:0
    instantiate(src.near,0,range+overlap)
    if(src.far)instantiate(src.far,range-overlap,far)
  }
  for(const {key,index,list} of groups.values())batch(key,index,list)
  function plantFerns(plants){
    const lists=distribute([...fernVariants.values()],plants,({az,gain,t,warm},{x,z,s})=>{
      shade.shadow(x,z,s*.39,.41)
      return instance('fern',x,z,s,az,-.013,gain,t,warm)
    })
    let i=0
    for(const index of fernVariants.keys())batch('fern',index,lists[i++])
    fernVariants.clear()
  }
  // Cache only the cells within reach of the macro lens. Pack their
  // matrices into four shared draws, even where several beds meet.
  const beds=new Map(),slots=[],variants=[0,5,8,11],feet=footprints()
  for(const f of world.finds)feet.add(f.x,f.z,f.id?footRadius(f):.029)
  // 16 floats for the transform followed by brightness, warmth and moisture. Include the longest
  // sprig offset in the cell query and a walking step in the draw radius.
  const stride=19,drawRadius=2.21,cellRadius=drawRadius+.18
  const mat=new T.Matrix4(),col=new T.Color(),q=new T.Quaternion(),pt=new T.Vector3(),scale=new T.Vector3()
  const tiltQ=new T.Quaternion(),normal=new T.Vector3()
  function bed({x,z,size,variant}){
    const r=random(variant^47621),ground=terrainSurface(),parts=variants.map(()=>[])
    for(let i=0;i<30*size*size;i++){
      const u=x+(r()-.5)*size,v=z+(r()-.5)*size
      const density=mossCover(u,v,world.month,world.trees)
      if(density<.32||density<r())continue
      const a=r()*TAU,dx=cos(a),dz=sin(a)
      // Broad, taller crests break into shorter, narrower fringes. Use
      // opposite samples to cancel the underlying incline of the hillside.
      const crest=2*ground(u,v)-ground(u-dx*.17,v-dz*.17)-ground(u+dx*.17,v+dz*.17)
      const h=(.61+.62*r())*(.63+.37*density)*(.82+.79*T.MathUtils.smoothstep(crest,-.012,.045))
      const tone=.79+.35*r(),warm=.93+.27*r()
      normal.set(ground(u-.04,v)-ground(u+.04,v),.08,ground(u,v-.04)-ground(u,v+.04)).normalize()
      tiltQ.setFromUnitVectors(up,normal)
      for(let j=0;j<10+17*density;j++){
        const along=(r()+r()-1)*.142,side=(r()+r()-1)*.077
        const X=u+dx*along-dz*side,Z=v+dz*along+dx*side
        const bucket=parts[floor(r()*4)],s=(.69+.66*r())*h*(1-2.7*Math.abs(along)),lum=tone*(.71+.38*r())
        q.setFromAxisAngle(up,r()*TAU).premultiply(tiltQ)
        if(feet.near(X,Z,0)||pathDist(X,Z)<.66)continue
        pt.set(X,ground(X,Z)-.002,Z);scale.set(s*1.82,s,s*1.75)
        mat.compose(pt,q,scale).toArray(bucket,bucket.length)
        col.setRGB(lum,warm,moisture(X,Z)).toArray(bucket,bucket.length)
      }
    }
    return parts.map(a=>new Float32Array(a))
  }
  let lastBed=null
  function closeTo(p,picked,visible=null){
    if(!picked&&lastBed&&p.x===lastBed.x&&p.z===lastBed.z&&visible===lastBed.visible)return
    lastBed=picked?null:{x:p.x,z:p.z,visible}
    const cells=coverCells(p,world.seed,1.25,cellRadius)
    if(picked)for(const [key,cell] of coverCells(picked,world.seed,1.25,cellRadius))cells.set(key,cell)
    for(const key of beds.keys())if(!cells.has(key))beds.delete(key)
    for(const [key,cell] of cells)if(!beds.has(key))beds.set(key,bed(cell))
    for(let i=0;i<variants.length;i++){
      let total=0
      for(const parts of beds.values())total+=parts[i].length/stride
      let o=slots[i]
      if(!total){if(o)scene.remove(o);continue}
      if(!o||o.instanceMatrix.count<total){
        if(o){scene.remove(o);o.dispose()}
        o=slots[i]=new T.InstancedMesh(models.sprigs[variants[i]].near,mats.sprigs,Math.ceil(total*1.4))
        o.userData.shared=true;o.frustumCulled=false
        o.setColorAt(0,col)
        o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.instanceColor.setUsage(T.DynamicDrawUsage)
      }
      let n=0
      for(const key of cells.keys()){
        const a=beds.get(key)[i]
        for(let j=0;j<a.length;j+=stride){
          const x=a[j+12],z=a[j+14]
          if((x-p.x)**2+(z-p.z)**2>drawRadius**2&&(!picked||(x-picked.x)**2+(z-picked.z)**2>drawRadius**2))continue
          // Allow space for the lifted bed and the largest tilted sprig.
          if(visible&&!visible(x,a[j+13],z,.31))continue
          for(let k=0;k<16;k++)o.instanceMatrix.array[n*16+k]=a[j+k]
          for(let k=0;k<3;k++)o.instanceColor.array[n*3+k]=a[j+16+k]
          n++
        }
      }
      o.count=n
      if(!n){scene.remove(o);continue}
      if(!o.parent)scene.add(o)
      for(const attr of [o.instanceMatrix,o.instanceColor]){
        attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);attr.needsUpdate=true
      }
    }
  }
  let last=null
  return {
    obstacles,hosts,closeTo,plantFerns,occupied,
    move(p,all=false,visible=null,picking=false){
      lodEye.value.set(p.x,p.z,p.photo?1:0)
      const yaw=p.yaw??0,dx=sin(yaw),dz=-cos(yaw)
      if(!all&&last&&last.visible===visible&&distance(p,last)<.33&&Math.abs(last.yaw-yaw)<.21)return
      // beginPick already included the moss around both the player and the mushroom.
      if(!all&&!picking)closeTo(p,null,visible)
      last=all?null:{x:p.x,z:p.z,yaw,visible}
      for(const {o,list,low,high,hasFar,extent} of meshes){
        let n=0
        if(all&&!o.material.userData.sunCaster){o.count=0;continue}
        for(const v of list){
          const d=(v.x-p.x)**2+(v.z-p.z)**2
          if(all?(hasFar&&low===0):(d<low||d>=high))continue
          // Close specimens may still enter the macro lens when crouching.
          if(!all&&d>9&&(v.x-p.x)*dx+(v.z-p.z)*dz<-.12*Math.sqrt(d)-1.4)continue
          if(!all&&visible&&extent&&!visible(v.x,v.mat.elements[13],v.z,v.scale*extent+.35))continue
          o.setMatrixAt(n,v.mat);o.setColorAt(n++,v.c)
        }
        o.visible=n>0;o.count=n
        if(n){
          for(const attribute of [o.instanceMatrix,o.instanceColor]){
            attribute.clearUpdateRanges();attribute.addUpdateRange(0,n*attribute.itemSize);attribute.needsUpdate=true
          }
        }
      }
    },
    dispose(){
      beds.clear()
      for(const o of slots)if(o){scene.remove(o);o.dispose()}
      for(const {o} of meshes)o.dispose()
      mats.sprigs.dispose()
    }
  }
}
