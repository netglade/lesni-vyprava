import {soilSites,nearSoil} from './soil.js'
import {textures,groundFiltering} from './forest-assets.js'
import {forestViewport} from './resolution.js'
import {mobile} from './mobile.js'
export {textures}
import {windAt} from './wind.js'
import {forestAmbience} from './audio.js'
import {footsteps,saplingBrush} from './footsteps.js'
import {Sprigs} from './conifers.js'
import {plantView,sprigVisibility} from './plant-visibility.js'
import {DistantWood,selectWood} from './wood-lod.js'
import {forestFloor} from './litter-field.js'
import {spray} from './foliage.js'
import {debris} from './debris.js'
import {forestDuff} from './duff.js'
import {geometryStream} from './geometry-stream.js'
import {mossBeds} from './epiphytes.js'
import {rhizosphere} from './roots.js'
import {brackets} from './brackets.js'
import {signpost,waymarks,markCentre} from './waymarks.js'
import {addTree} from './trees.js'
import {wildlife} from './wildlife.js'
import {insects} from './insects.js'
import {insectCover,insectHabitats} from './insect-habitats.js'
import {horizon} from './horizon.js'
import {standImpostors} from './impostors.js'
import {obstacles} from './walk.js'
import {sight} from './aim.js'
import {thumbPad,thumbJoint} from './mushrooms.js'
import {handData} from './glove.js'
import {thicket,thicketSeeds} from './thicket.js'
import {coniferRadius,regrowth} from './regrowth.js'
import {direction,sunlight} from './sunlight.js'
import {scans,planLandscape,mountLandscape,barkScans} from './details.js'
import {placeFinds,understory} from './foraging.js'
import {meadow} from './meadow.js'
import {settleLogs,deadwood} from './deadwood.js'
import {localCover,grass} from './groundcover.js'
import {selectLeaves} from './vegetation-lod.js'
import {environment} from './reflection.js'
import {equipment,picking,harvestContact,closeShadows,holdKnife} from './harvest.js'
import {macroLens} from './lens.js'
import {litter,sticks} from './features.js'
import * as T from './vendor/three.module.min.js'
import {orchard} from './fruit.js'
import {random, distance,sign,start, elevation as height,pathDist,treadAt,terrainSurface,clearing,moisture,area,nursery,placementScale} from './ecology.js'
import {makeShade,grain,shader,sky} from './light.js'

const {sin,cos,hypot,PI}=Math, TAU=2*PI
const vec=(x,y,z)=>new T.Vector3(x,y,z)
let renderer

// Combine each grove into a small number of indexed buffers, including all
// trunks, tapered roots and branches. Separate chunks let WebGL cull distant groves.
export class Batch {
  pos=[]; n=[]; uv=[]; tone=[]; faces=[]
  constructor(bark=false,leaves=false,compact=false){
    if(bark)this.barkInfo=[]
    if(leaves)this.flex=[]
    this.compact=compact
  }
  static crown(month,compact=false){
    const crown=new Batch(false,true,compact)
    crown.month=month
    // Only September needs two colours per vertex, August and October.
    if(month===9)crown.autumnTone=[]
    return crown
  }
  point(x,y,z,nx,ny,nz,u,v,t,info,flex=.41){
    if(this.flex)this.flex.push(Math.round(180*flex))
    if(this.barkInfo){
      if(info){
        // Keep a whole number of tiles around the trunk, including the
        // shared root ring. Branches already use metric bark coordinates.
        if(info[0]>0)u*=t.repeat??1
        this.barkInfo.push(Math.round(255*info[0]),Math.round(255*info[1]),Math.round(255*info[2]),Math.round(255*info[3]))
      }else this.barkInfo.push(0,0,255,0)
    }
    this.pos.push(x,y,z);this.n.push(nx,ny,nz);this.uv.push(u,v)
    this.tone.push(t[0],t[1],t[2])
    if(this.autumnTone){
      const offset=t.length===6?3:0 // Birch ribs keep the same colour.
      this.autumnTone.push(t[offset],t[offset+1],t[offset+2])
    }
  }
  quad(a,b,c,d){this.faces.push(a,b,d,b,c,d)}
  spray(slot,p,...args){
    if(slot===0||slot===2){
      const kind=this.baseY===undefined?'outer':p.y-this.baseY<5?'lower':'upper'
      return (slot===0?this.fir:this.pine).add(kind,p,...args.slice(0,8))
    }
    spray(this,slot,p,...args)
  }
  wood(from,to,r1,r2,sides,col,uv=0,end=1,rough=0){
    const tangent=to.clone().sub(from).normalize()
    const right=vec(0,0,1).cross(tangent).normalize()
    const top=right.clone().cross(tangent).normalize()
    const a=this.pos.length/3
    for(let i=0;i<=sides;i++){
      const n=TAU*i/sides
      const x=cos(n)*right.x+sin(n)*top.x,y=cos(n)*right.y+sin(n)*top.y,z=cos(n)*right.z+sin(n)*top.z
      const f=1+rough*(sin(n*5.0)*.62+sin(n*3.0)*.38)
      for(let j=0;j<2;j++){
        const p=j?to:from,r=(j?r2:r1)*f
        this.point(p.x+x*r,p.y+y*r,p.z+z*r,x,y,z,i/sides,j?end:uv,col)
      }
      if(i){const k=a+i*2;this.quad(k-2,k-1,k+1,k)}
    }
  }
  mesh(material,scene){
    if(!this.pos.length)return
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    const packed=(key,array,Type,n,scale)=>{
      const data=new Type(array.length)
      for(let i=0;i<array.length;i++)data[i]=Math.round(array[i]*scale)
      g.setAttribute(key,new T.BufferAttribute(data,n,true))
    }
    if(this.flex){
      // UV resolution remains finer than 1/20 of a texel on the 3K map.
      packed('uv',this.uv,Uint16Array,2,65535)
      packed('tone',this.tone,Uint8Array,3,102)
      if(this.autumnTone)packed('autumnTone',this.autumnTone,Uint8Array,3,102)
      packed('normal',this.n,Int8Array,3,127)
      g.setAttribute('flex',new T.Uint8BufferAttribute(this.flex,1,true))
    }else if(this.compact&&this.barkInfo){
      // Keep joins at full precision. Bark repeats outside [0,1] and birch
      // colours exceed 1, so only the unit normals use normalized bytes.
      packed('normal',this.n,Int8Array,3,127)
      for(const [name,array,size] of [['uv',this.uv,2],['tone',this.tone,3]]){
        const attr=new T.Float16BufferAttribute(array.length,size)
        for(let i=0;i<array.length;i++)attr.array[i]=T.DataUtils.toHalfFloat(array[i])
        g.setAttribute(name,attr)
      }
    }else{
      for(const [name,array,size] of [['normal',this.n,3],['uv',this.uv,2],['tone',this.tone,3]])
        g.setAttribute(name,new T.Float32BufferAttribute(array,size))
    }
    if(this.barkInfo)g.setAttribute('barkInfo',new T.Uint8BufferAttribute(this.barkInfo,4,true))
    if(this.distant)this.distant.attach(g,this.faces)
    else g.setIndex(this.faces)
    const m=new T.Mesh(g,material);m.matrixAutoUpdate=false;scene.add(m)
    return m
  }
}
// Fragments of gravel and chips of stone pressed into the worn tread.
export function gravel(scene,uniforms,world,patch,shade){
  const rand=random(world.seed^0x9ba3),meshes=new Map(),ground=terrainSurface()
  for(let i=0;i<(patch?16:14300);i++){
    const z=patch?patch.z+rand()-.5:rand()*116-58,x=patch?patch.x+rand()-.5:rand()*116-58,margin=pathDist(x,z)
    if(margin>.82||hypot(x,z)>58)continue
    const {edge,fade}=treadAt(x,z,margin)
    if(!patch&&(edge>1.3||rand()<.36*fade))continue
    const warm=rand(),wet=T.MathUtils.smoothstep(moisture(x,z),.41,.84)
    const size=.021+.032*rand()**2+.018*Math.min(1,edge)
    for(let n=0,count=3+rand()*10;n<count;n++){
      const a=rand()*TAU,d=.34*rand()**1.5
      const X=x+d*cos(a),Z=z+d*sin(a),k=floorTile(X,Z)
      const margin=pathDist(X,Z)
      if(margin>.83)continue
      if(!meshes.has(k))meshes.set(k,new Batch())
      const b=meshes.get(k),base=b.pos.length/3,sz=.006+size*rand()**2.7
      const angle=rand()*TAU,wide=sz*(.4+.54*rand()),chip=(.36+.26*rand())*(1-.23*wet)
      const c=[chip*(1.06+.21*warm),chip,chip*(.98-.26*warm)]
      const h=sz*(.31+.25*rand())*(.47+.53*T.MathUtils.smoothstep(margin,.11,.4))
      if(sz>.023)shade?.shadow(X,Z,sz*1.63,.35)
      // A chipped upper facet and a buried skirt sit on the actual triangles.
      // The more exposed stones have a distinct shoulder even at eye level.
      b.point(X,ground(X,Z)+h,Z,0,sz,0,0,0,c)
      for(let j=0;j<6;j++){
        const a=(j+.26*rand())*TAU/6,l=cos(a)*sz*(.78+rand()*.37),w=sin(a)*wide
        const u=l*cos(angle)-w*sin(angle),v=l*sin(angle)+w*cos(angle)
        const s=.45+.32*rand(),U=X+s*u,V=Z+s*v
        b.point(U,ground(U,V)+h*(.57+.32*rand()),V,u,sz*1.23,v,0,0,c)
        b.point(X+u,ground(X+u,Z+v)-.003,Z+v,u,sz*.37,v,0,0,c.map(ch=>ch*.73))
        const p=base+1+2*j,q=base+1+2*((j+1)%6)
        b.faces.push(base,q,p)
        b.quad(p,q,q+1,p+1)
      }
    }
  }
  const mat=shader('GRAVEL',uniforms)
  function floorTile(x,z){return Math.floor(x/16)+':'+Math.floor(z/16)}
  for(const b of meshes.values()){
    const mesh=b.mesh(mat,scene)
    mesh.geometry.computeBoundingBox()
    mesh.userData.drawDistance=18
  }
}
export function terrainTile(scene,mat,trees,X,Z,fine=true,heights){
  const b=new Batch(),n=fine?120:24,step=20/n,stride=n+3,H=new Float32Array(stride*stride)
  const bedding=forestFloor(trees,X,Z,n),wear=new Uint8Array(2*(n+1)*(n+1))
  for(let j=-1;j<=n+1;j++)for(let i=-1;i<=n+1;i++){
    H[(j+1)*stride+i+1]=height(X+i*step,Z+j*step)
  }
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=X+i*step,z=Z+j*step,k=(j+1)*stride+i+1
    let y=H[k]
    if(fine&&Math.abs(x)===60&&j%5)y=T.MathUtils.lerp(H[k-j%5*stride],H[k+(5-j%5)*stride],(j%5)/5)
    if(fine&&Math.abs(z)===60&&i%5)y=T.MathUtils.lerp(H[k-i%5],H[k+5-i%5],(i%5)/5)
    const index=j*(n+1)+i,d=pathDist(x,z),wet=moisture(x,z)
    let margin=d
    if(d<1.38){
      const {edge,fade,hollow}=treadAt(x,z,d)
      margin=edge*.5
      wear[index*2]=Math.round(255*fade)
      wear[index*2+1]=Math.round(255*(.26+.74*hollow)*T.MathUtils.smoothstep(wet,.49,.79))
    }
    if(fine&&heights)heights[(6*Z+j+360)*721+6*X+i+360]=y
    b.point(x,y,z,H[k-1]-H[k+1],2*step,H[k-stride]-H[k+stride],
      margin,wet,bedding(index))
    if(i&&j){const q=j*(n+1)+i;b.quad(q,q-1,q-n-2,q-n-1)}
  }
  const mesh=b.mesh(mat,scene)
  mesh.geometry.setAttribute('stand',new T.BufferAttribute(bedding.stand,1,true))
  mesh.geometry.setAttribute('grove',new T.BufferAttribute(bedding.grove,4,true))
  mesh.geometry.setAttribute('wear',new T.BufferAttribute(wear,2,true))
  return mesh
}
function terrain(scene,mat,trees,heights,soil){
  // Sample the heightfield once per grid point, with a one-point border for
  // normals. On the shared rim snap the fine edge to the outer mesh's chords.
  const meshes=[]
  for(let X=-120;X<120;X+=20)for(let Z=-120;Z<120;Z+=20){
    if(hypot(X+10,Z+10)>138)continue
    const fine=Math.max(Math.abs(X+10),Math.abs(Z+10))<60
    const mesh=terrainTile(scene,mat,trees,X,Z,fine,heights)
    if(fine)soil.register(X,Z,mesh)
    meshes.push(mesh)
  }
  return meshes
}
export function sapling(chunk,x,z,h,bearing,rnd,shade){
  const pine=area(x,z)==='borovice',y=height(x,z),b=pine?chunk.pine:chunk.fir
  const scale=pine?.22+h*.286:Math.min(.22+h*.286,.477*h),branches=27+Math.floor(h*12)
  const lean=(rnd()-.5)*.24
  const stem=u=>{
    const f=pine?0:.0069*h*sin(u*PI)
    return vec(x+lean*u+f*sin(8*u+bearing),y-.04+(h+.04)*u,z+f*cos(6*u+bearing))
  }
  if(pine)chunk.wood.wood(stem(0),stem(1),.014*h,.002,5,[.9,.83,.72])
  else{
    // Bends are slight so a branch rooted on this centreline always
    // stays inside the nearest pair of trunk rings.
    const sides=9,n=14
    for(let i=0;i<=n;i++){
      const u=i/n,p=stem(u),r=.014*h*(1-u)**.9+.0016
      for(let j=0;j<=sides;j++){
        const angle=j*TAU/sides+bearing,dx=cos(angle),dz=sin(angle)
        const width=r*(1+.032*sin(3*angle+12*u)+.051*cos(5*angle-7*u))
        chunk.wood.point(p.x+dx*width,p.y,p.z+dz*width,dx,.016,dz,j/sides,1.49*u*h,[.92,.88,.79])
        if(i&&j){
          const k=chunk.wood.pos.length/3-1
          chunk.wood.quad(k-sides-2,k-sides-1,k,k-1)
        }
      }
    }
  }
  shade.shadow(x,z,scale*1.41,.63)
  // Both species consume four draws per branch from the shared understory
  // stream. Extra shoots between whorls must not move any neighbouring trees.
  const radius=coniferRadius(x,z,h,pine)
  if(pine){
    for(let i=0;i<branches;i++){
      const heading=rnd(),extent=rnd(),slope=rnd(),u=i/branches
      const az=bearing+(i*2.39+.38*heading)
      const l=radius*(.64+.66*extent)*(1-u*.81)*(.94+.14*sin(u*25+bearing))
      const rise=l*(u*.69-.12-slope*.28)
      const py=y+h*(.12+.85*u+.012*sin(25*u+az))
      const tint=.92+u*.36+rnd()*.22
      const base=stem((py-y+.04)/(h+.04))
      b.add('young',base,az,l,rise,l*.51,-.087*l,.52*sin(az),[tint*.75,tint*.79,tint*.69],.44*cos(az*2.3))
    }
    return
  }
  // Five main boughs share a height and a taper. Most of the variation
  // lives at the foot of the crown so the tip narrows towards one bud.
  const warm=.89+.16*cos(x+z*2)
  const layers=Math.max(5,Math.round(branches/6.1))
  const top=.924-.008*cos(bearing),whorl=5
  const at=v=>stem((v*h+.04)/(h+.04))
  const tint=k=>[k*.85*warm,k*.95,k*.92/warm]
  for(let i=0;i<layers;i++){
    const lo=Math.round(i*branches/layers),count=Math.round((i+1)*branches/layers)-lo
    const t=i/(layers-1),u=.135+(top-.135)*(t+.04*t*(1-t)*sin(bearing))
    const phi=bearing+i*2.08+.11*sin(1.7*i+bearing)
    const reach=radius*((1-u)/.865)**.865*(1-.09*Math.exp(-t*16))
    for(let j=0;j<count;j++){
      const heading=rnd(),extent=rnd(),slope=rnd(),tone=rnd()
      const secondary=j>=whorl
      const a=phi+(j%whorl)*TAU/whorl+(heading-.5)*.24+(secondary?1.84:0)
      const v=u+(.009-.004*t)*sin(2.4*a+11*t)+(secondary?.36*(1-u)/(layers-i):0)
      const base=at(v)
      const len=reach*(1+(extent-.5)*(.21-.12*t))*(secondary?.59:1)
      const lift=.014+.54*t**1.42+(slope-.49)*.16+(secondary?.06:0)
      const hue=.845+.29*u+.19*tone
      b.add('young',base,a,len,len*(t<.5?Math.min(.19,lift):lift),len*(.544+.024*sin(a*3.1)),
        -len*(.052+.06*(1-t)),.38*sin(a+1.6*i),tint(hue),.28*cos(a*2.3))
    }
  }
  // Shorter, shaded shoots fill gaps without widening the silhouette.
  for(let i=0;i<layers-1;i++){
    const t=(i+.45)/(layers-1),u=.135+(top-.135)*t,reach=radius*((1-u)/.865)**.895
    for(let j=0;j<4;j++){
      const a=bearing+2.08*i+.66+j*TAU/4
      const base=at(u+.014*sin(a*7+i))
      const len=reach*(.64+.13*cos(a*3+9*i)),rise=len*(.078+.29*t+.12*cos(a*4.3))
      const hue=.77+.31*t+.065*sin(a*4.57)
      b.add('tip',base,a,len,rise,len*.44,-.072*len,.52*cos(a*1.31),tint(hue),.32*sin(a*2.7))
    }
  }
  const leader=h*(1-top)
  b.add('young',at(top),bearing,.022*leader,leader*1.02,.21*leader,0,.1,[1.12,1.24,.98])
}
// Reproduce the cover used to choose ant trails in saved expeditions.
export function coniferCover(world,rnd,cover){
  const obstacles=[...world.trees,...world.rocks,...world.finds.map(f=>({...f,r:placementScale(f)*.24+.14})),{...start,r:2.9},{...sign,r:1.1}]
  for(let i=0;i<1180;i++){
    const X=rnd()*144-72,Z=rnd()*144-72
    if(hypot(X,Z)>72||clearing(X,Z)<8.6)continue
    const site=area(X,Z),conifer=site==='borovice'||site==='smrk'
    if(!conifer&&rnd()<.60)continue
    const age=.69+(2.98+nursery(X,Z)*1.3)*rnd(),size=1+Math.floor(4*rnd()**1.5)
    for(let j=0;j<size;j++){
      const a=rnd()*TAU,d=j?.53+rnd()*2.2:0
      const x=X+cos(a)*d,z=Z+sin(a)*d,h=age*(j?.19+.75*rnd():1)
      if(pathDist(x,z)<.71+.28*h||obstacles.some(p=>(x-p.x)**2+(z-p.z)**2<(p.r+.30*h)**2))continue
      // Preserve the pollen stream too: bearing, lean and four draws per branch.
      for(let k=0;k<2+4*(27+Math.floor(h*12));k++)rnd()
      cover.plant(x,z,h*.23)
      obstacles.push({x,z,r:h*.20})
    }
  }
}
function pollen(scene,rnd){
  const a=[]
  for(let i=0;i<6400;i++)a.push(rnd()*126-63,rnd()*6-1,rnd()*126-63)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(a,3))
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`
    varying float alpha;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
      gl_PointSize=clamp(23./max(1.,-p.z),1.,7.);
      alpha=.58*(1.-smoothstep(3.,16.,-p.z));
    }`,fragmentShader:`varying float alpha;void main(){float a=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(1.,.88,.55,a*alpha);}`})
  const dust=new T.Points(g,m);scene.add(dust);return dust
}
// Keep the plan independent of the camera, rendering quality and basket.
export function planForest(base,models,rnd=random(base.seed+336)){
  const growth=insectCover(),layout=planLandscape(base,models,growth)
  const fungi=brackets(base.seed)
  fungi.onWood(layout.hosts)
  settleLogs(layout.hosts,fungi.sites)
  coniferCover(base,rnd,growth)
  const seeds=thicketSeeds(base,growth)
  const {sites}=insectHabitats(base,layout.occupied,growth,layout.hosts)
  const plan=regrowth(base,layout.hosts,sites)
  const fronds=understory(plan)
  const finds=placeFinds(base,plan,layout,sites,seeds,fronds)
  return {world:{...base,finds},layout,fungi,seeds,sites,plan,fronds}
}

// Draw the actual materials and instance attributes once, without starting
// an encounter. None of these models need to be in the player's view yet.
export async function warmFauna(renderer,scene,camera,groups){
  const hidden=[],culled=[],levels=[]
  for(const group of groups)group.traverse(node=>{
    if(!node.visible){hidden.push(node);node.visible=true}
    if(node.isMesh&&node.frustumCulled){culled.push(node);node.frustumCulled=false}
    // Let both the close and distant bee and flower meshes reach the GPU.
    if(node.isLOD&&node.autoUpdate){levels.push(node);node.autoUpdate=false}
  })
  try{
    await Promise.all(groups.map(group=>renderer.compileAsync(group,camera,scene)))
    renderer.render(scene,camera)
  }finally{
    for(const node of hidden)node.visible=false
    for(const node of culled)node.frustumCulled=true
    for(const node of levels)node.autoUpdate=true
  }
}

export async function makeForest(canvas,baseWorld,origin=start,observe){
  const [[leaves,moss,surface,bark,barkN,ground,groundN,gloves,glovesN,shoots,fibreMap],library,hands]=await Promise.all([textures(),scans(),handData()])
  const {maps}=library
  // The canvas only receives a full-screen quad. The lens owns the scene depth texture.
  if(!renderer)renderer=new T.WebGLRenderer({canvas,antialias:false,depth:false,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(67,1,.028,96)
  observe?.({renderer,scene,camera,THREE:T})
  scene.environment=await environment();scene.environmentIntensity=.54
  const rnd=random(baseWorld.seed+336)
  const {world,layout,fungi,seeds,sites,plan,fronds}=planForest(baseWorld,library.models,rnd)
  if(mobile)await new Promise(resolve=>setTimeout(resolve,0))
  const shade=makeShade(world)
  const uniforms={fibreMap:{value:fibreMap},bark:{value:bark},barkN:{value:barkN},ground:{value:ground},groundN:{value:groundN},shade:{value:shade.map},noiseMap:{value:grain()},moss:{value:moss},surface:{value:surface},time:{value:0},autumn:{value:Math.max(0,(world.month-8)/3)},forestMonth:{value:world.month}}
  for(const name of ['trail','trail-n','needles','needles-n','oak',...barkScans.flatMap(k=>[k,k+'-n']),'litter'])uniforms[name.replace('-n','N')]={value:maps[name]}
  Object.assign(uniforms,{crownCover:{value:null},crownDepth:{value:null},crownMatrix:{value:new T.Matrix4()},sunMatrix:{value:new T.Matrix4()},sunDepth:{value:null},sunVector:{value:direction},sunPixel:{value:0}})
  uniforms.windStrength={value:0}
  uniforms.steady={value:false}
  uniforms.windLag={value:0}
  uniforms.focusEye={value:new T.Vector3()}
  const contact=harvestContact()
  Object.assign(uniforms,contact.uniforms)
  const beds=soilSites(world),soil=nearSoil(scene,world,beds,uniforms)
  const mats={wood:shader('WOOD',uniforms),fir:shader('TIPS',uniforms,shoots),pine:shader('TIPS',uniforms,shoots),crown:shader('LEAF',uniforms,leaves),ground:shader('GROUND',uniforms)}
  if(world.month===9)mats.crown.defines.SEPTEMBER=1
  sky(scene,uniforms)
  // Reuse the fine grid, including its diagonal, at the feet of scans.
  const heights=new Float32Array(721*721)
  const groves=terrain(scene,mats.ground,world.trees,heights,soil)
  const soilGrid=new T.DataTexture(heights,721,721,T.RedFormat,T.FloatType)
  soilGrid.needsUpdate=true
  const chunks={},treeGroups=new Map()
  function group(x,z){
    const key=Math.floor(x/16)+':'+Math.floor(z/16)
    if(chunks[key])return chunks[key]
    const crown=Batch.crown(world.month,mobile)
    crown.fir=new Sprigs(false);crown.pine=new Sprigs(true)
    return chunks[key]={wood:new Batch(true,false,mobile),fir:crown.fir,pine:crown.pine,crown}
  }
  // Convert one stand at a time. This bounds the temporary JS arrays, and
  // culling is always per whole stand, never a trunk separate from its crown.
  function flush(trees=true){
    for(const [k,chunk] of Object.entries(chunks)){
      const first=groves.length
      for(const [name,b] of Object.entries(chunk)){
        let material=mats[name]
        if(b.marks){
          material=shader('WOOD',{...uniforms,marks:{value:b.marks}})
          material.defines.WAYMARKS=b.marks.length
        }
        if(b instanceof Sprigs){b.flush(material,scene,groves);continue}
        const mesh=b.mesh(material,scene)
        if(mesh)groves.push(mesh)
      }
      if(trees&&!mobile){
        if(!treeGroups.has(k))treeGroups.set(k,[])
        treeGroups.get(k).push(...groves.slice(first))
      }
      delete chunks[k]
    }
  }
  const matsMoss=mossBeds(scene,uniforms,library,world.seed),site=rhizosphere(world,matsMoss)
  const duff=forestDuff(scene,world,uniforms,beds,true)
  Object.assign(mats.ground.uniforms,duff.contact)
  mats.ground.defines.FLOOR_CONTACT=1
  // Soil displacement and contact shadows bring the ground to 17 samplers.
  // Keep the sun shadow and omit only the extra canopy contrast on 16-slot phones.
  if(mobile&&renderer.capabilities.maxTextures<17)mats.ground.defines.NO_CROWN_COVER=1
  const cones=debris(scene,world,uniforms)
  const marker=signpost(scene,shade,maps,uniforms)
  const targets=new Map(waymarks(world).map(({from,host})=>[host,Math.atan2(from.x-host.x,from.z-host.z)]))
  const stands=new Map()
  for(const t of world.trees){
    const key=Math.floor(t.x/16)+':'+Math.floor(t.z/16)
    if(!stands.has(key))stands.set(key,[])
    stands.get(key).push(t)
  }
  // Give Safari a chance to reclaim the temporary arrays and repaint the
  // loading screen between groups of trees, before allocating shadow maps.
  let nextBreak=mobile?performance.now()+100:Infinity
  for(const stand of stands.values()){
    for(const t of stand){
      const {wood,crown,fir,pine}=group(t.x,t.z)
      wood.distant??=new DistantWood()
      crown.baseY=t.y
      const rings=addTree(t,wood,crown,fir,random(world.seed^Math.imul(t.index+1,74287)),uniforms.autumn.value,shade,pine,site)
      if(targets.has(t))(wood.marks??=[]).push(markCentre(t,rings,targets.get(t)))
      duff.addTree(t,rings[0])
      fungi.onTree(t,rings)
      // Bound temporary number arrays and keep most indices 16-bit. Split
      // only between trees so each trunk and its crown are culled together.
      if(mobile&&Math.max(wood.pos.length,crown.pos.length)>3*48000)flush()
    }
    flush()
    if(mobile&&performance.now()>=nextBreak){
      await new Promise(resolve=>setTimeout(resolve,0))
      nextBreak=performance.now()+100
    }
  }
  const groundUniforms={...uniforms,soilGrid:{value:soilGrid}}
  const objects=mountLandscape(scene,world,shade,groundUniforms,library,layout,duff)
  const shelves=fungi.mesh(scene,uniforms)
  sticks(world,group,shade,null,duff);litter(scene,world,uniforms)
  flush(false)
  // All obstacles are known now. Overlap the first neighbourhood with the
  // remaining forest bake and wait for it before showing even a saved game.
  const fruit=orchard(scene,world,random(world.seed^941328),uniforms,true)
  const stream=geometryStream(fruit,duff,origin)
  beds.shelter(sites)
  for(const s of sites)if(s.kind==='nest')shade.shadow(s.x,s.z,.63,.64)
  deadwood(scene,world,objects,matsMoss,shade,uniforms,maps,plan,sites)
  objects.plantFerns(plan.ferns)
  const scrub=thicket(scene,world,shade,groundUniforms,seeds,plan)
  const shape=random(world.seed^0x7d36b)
  for(const {x,z,s} of plan.conifers)sapling(group(x,z),x,z,s,shape()*TAU,shape,shade)
  flush()
  objects.move(start,true);cones.move(start)
  meadow(scene,world,uniforms,objects.occupied,shade)
  if(mobile)await new Promise(resolve=>setTimeout(resolve,0))
  const canopyTarget=sunlight(renderer,scene,uniforms)
  horizon(group,world,random(world.seed^3789))
  flush()
  for(const m of groves){
    if(!m.geometry.boundingBox)m.geometry.computeBoundingBox()
    if(m.geometry.attributes.sprigRoot)m.userData.selectSprigs=sprigVisibility(m.geometry)
    // Leave room for swaying tips and the subpixel offsets of the photo lens.
    m.geometry.boundingBox.expandByScalar(.26)
  }
  const distant=mobile?null:standImpostors(renderer,scene,treeGroups)
  const frustum=new T.Frustum(),viewProjection=new T.Matrix4(),plantSelection=plantView()
  function cull(visible=null){
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    soil.cull(frustum)
    distant?.select(camera,frustum,!!visible)
    for(const m of groves){
      if(m.userData.standView?.active){m.visible=false;continue}
      const box=m.geometry.boundingBox
      const distance=frustum.intersectsBox(box)?box.distanceToPoint(camera.position):Infinity
      m.visible=distance<80
      if(m.visible&&m.geometry.userData.fullWood)selectWood(m.geometry,visible?distance:0)
      if(m.visible&&m.userData.selectSprigs){
        m.userData.selectSprigs(visible,distance)
        m.visible=m.geometry.instanceCount>0
      }
    }
    distant?.capture(camera)
  }
  const ambience=forestAmbience(world)
  const animals=wildlife(scene,world,uniforms,objects.obstacles)
  const bugs=insects(scene,world,uniforms,maps,sites)
  gravel(scene,uniforms,world,null,shade)
  shade.finish()
  scene.fog=new T.FogExp2(0x9ba39e,.022)
  scene.add(new T.HemisphereLight(0xf3f7ff,0x857754,.95))
  const sun=new T.DirectionalLight(0xffe5bf,1.81);sun.position.copy(direction);scene.add(sun)
  const spores=pollen(scene,rnd)
  mats.ground.defines.ROOT_CONTACTS=fruit.contacts.roots.value.length
  Object.assign(mats.ground.uniforms,fruit.contacts)
  const cover=localCover(scene,world,uniforms,true)
  grass(scene,world,uniforms)
  const groundChunks=scene.children.filter(m=>m.userData.drawDistance)
  const gear=equipment(scene,gloves,glovesN,hands,uniforms),lens=macroLens(renderer,uniforms,world.trees),shadows=closeShadows(scene,sun,renderer,soil.height)
  // Pay the cost of the shadow/deformation programs while the loading
  // screen is up. The first reach must not pause to compile a glove shader.
  const warmup=new T.WebGLRenderTarget(48,32)
  gear.root.visible=true;gear.root.position.set(start.x,2,start.z-.48)
  gear.left.position.set(-.06,.02,.02);gear.right.position.set(.03,0,0)
  camera.position.set(start.x,2,start.z);camera.updateMatrixWorld()
  soil.move(start)
  shadows.on(start)
  const hidden=[]
  for(const node of scene.children)if(node!==gear.root&&!node.isLight&&node.visible){
    hidden.push(node);node.visible=false
  }
  renderer.setRenderTarget(warmup)
  try{
    renderer.render(scene,camera)
    // Walking uses the forest light without the hand's close-up shadow.
    gear.root.visible=false;sun.castShadow=false
    await warmFauna(renderer,scene,camera,[bugs.root,animals.prepare()])
  }finally{
    renderer.setRenderTarget(null);warmup.dispose()
    for(const node of hidden)node.visible=true
    shadows.off();gear.root.visible=false
  }
  const barriers=[...obstacles(world),...objects.obstacles]
  let harvest,photoTime
  const resize=forestViewport(renderer,camera)
  await stream.ready
  const filterGround=groundFiltering(renderer,uniforms)
  const selector=sight(fruit.items,camera,lens.unobscured)
  const step=footsteps(world,fronds),brush=saplingBrush(plan)
  return {
    world,obstacles:objects.obstacles,
    redraw:lens.redraw,
    context:()=>renderer.getContext(),
    walk(player,dx,dz,dt){
      const moved=Math.hypot(dx,dz)
      if(!moved||dt<=0)return
      step(player,moved)
      brush(player,dx/moved,dz/moved,moved/dt)
    },
    ground(x,z){soil.move({x,z});return soil.height(x,z)},
    beginPick(f,player){objects.closeTo(player,f);shadows.on(f);harvest=picking(gear,fruit.items[f.index],f,player,soil.height,barriers)},
    endPick(){if(harvest){objects.closeTo(camera.position);harvest.end();
      thumbPad.set(0,-100,0);thumbJoint.copy(thumbPad)
      contact.clear();shadows.off();harvest=null;camera.fov=camera.aspect<1?74:67;camera.updateProjectionMatrix()}},
    render(player,time,quality,progress=0,wind=windAt(time),route){
      const size=resize(canvas.clientWidth||innerWidth,canvas.clientHeight||innerHeight,devicePixelRatio,player.photo?1:quality)
      uniforms.steady.value=!player.photo&&!harvest
      filterGround(uniforms.steady.value)
      const {x,y,z,yaw,pitch}=player
      soil.move(player)
      camera.position.set(x,y,z)
      camera.rotation.set(pitch,-yaw,0,'YXZ')
      if(!harvest){
        const field=camera.aspect<1?74:67
        const angle=player.photo?2*Math.atan(Math.tan(field*PI/360)/player.zoom)*180/PI:field
        if(Math.abs(camera.fov-angle)>.0001){camera.fov=angle;camera.updateProjectionMatrix()}
        camera.updateMatrixWorld()
      }
      const visible=uniforms.steady.value?plantSelection(camera):null
      uniforms.focusEye.value.copy(camera.position)
      for(const m of shelves)m.visible=m.geometry.boundingBox.distanceToPoint(camera.position)<21.5
      cover.move(player);objects.move(player,false,visible,!!harvest);scrub.move(player,false,visible)
      stream.move(player,route)
      matsMoss.move(player);duff.move(player);cones.move(player)
      for(const m of groundChunks){
        const {leafSplit,drawDistance}=m.userData
        m.visible=leafSplit?selectLeaves(m.geometry,player,leafSplit,drawDistance):m.geometry.boundingBox.distanceToPoint(camera.position)<drawDistance
      }
      if(player.photo){photoTime??=time;time=photoTime}else photoTime=undefined
      uniforms.time.value=time
      uniforms.windStrength.value=player.photo?windAt(time):wind
      // Sample the same clock for the trailing edge, even in a frozen photograph.
      uniforms.windLag.value=windAt(time-.58)
      spores.position.set(.66*sin(time*.27),.42*sin(time*.53),.36*cos(time*.46))
      ambience.move(player,time,wind,!!harvest)
      animals.move(player,time,!!harvest)
      bugs.move(player,time,!!harvest)
      fruit.move(player)
      if(harvest){
        const optics=harvest.update(progress,camera,time)
        shadows.fade(optics.amount)
        uniforms.focusEye.value.copy(camera.position)
        gear.root.updateMatrixWorld(true)
        gear.contact(thumbPad,thumbJoint)
        contact.update(gear,optics.amount)
        camera.updateMatrixWorld()
        cull()
        lens.render(scene,camera,optics,size)
      }else{
        gear.root.visible=!!player.knife&&!player.photo
        if(player.knife){
          gear.root.rotation.copy(camera.rotation)
          gear.root.position.copy(camera.position)
          gear.left.visible=false
          const hand=gear.right
          hand.visible=true
          holdKnife(hand,camera.aspect,time)
        }
        cull(visible)
        lens.render(scene,camera,player.photo?{focus:-1,amount:Math.min(.83,(player.zoom-1)*.32)}:{focus:.38,amount:0},size)
      }
    },
    hover:selector.hover,
    target:selector.at,
    aimAt:selector.aimAt,
    dispose(){
      stream.dispose()
      distant?.dispose()
      filterGround(false)
      ambience.stop()
      soil.dispose();marker.dispose();duff.dispose();soilGrid.dispose();cones.dispose();matsMoss.dispose();animals.dispose();bugs.dispose();fruit.dispose()
      const mats=new Set()
      scene.traverse(m=>{if(!m.userData.shared)m.geometry?.dispose();if(m.material)for(const mat of [m.material].flat())mats.add(mat)})
      mats.forEach(m=>{if(m.map!==gloves)m.map?.dispose();m.dispose()})
      objects.dispose();scrub.dispose();canopyTarget.dispose();lens.dispose();shadows.dispose();shade.map.dispose();uniforms.noiseMap.value.dispose()
      scene.clear()
    }
  }
}
