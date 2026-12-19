import {windAt} from './wind.js'
import {Sprigs} from './conifers.js'
import {forestFloor} from './litter-field.js'
import {spray} from './foliage.js'
import {debris} from './debris.js'
import {forestDuff} from './duff.js'
import {mossBeds} from './epiphytes.js'
import {rhizosphere} from './roots.js'
import {brackets} from './brackets.js'
import {trailFurniture} from './waymarks.js'
import {addTree} from './trees.js'
import {wildlife} from './wildlife.js'
import {horizon} from './horizon.js'
import {sight} from './aim.js'
import {thumbPad,thumbJoint} from './mushrooms.js'
import {handData} from './glove.js'
import {thicket} from './thicket.js'
import {direction,sunlight} from './sunlight.js'
import {scans,landscape,barkScans} from './details.js'
import {localCover,grass} from './groundcover.js'
import {selectLeaves} from './vegetation-lod.js'
import {environment} from './reflection.js'
import {equipment,picking,closeShadows,holdKnife} from './harvest.js'
import {macroLens} from './lens.js'
import {litter,sticks} from './features.js'
import * as T from './vendor/three.module.min.js'
import {orchard} from './fruit.js'
import {random, distance,sign,start, elevation as height,pathDist,clearing,moisture,area,nursery} from './ecology.js'
import {makeShade,grain,shader,sky} from './light.js'

const {sin,cos,hypot,PI}=Math, TAU=2*PI
const vec=(x,y,z)=>new T.Vector3(x,y,z)
let assets, renderer
export function textures(){
  if(!assets){
    const loader=new T.TextureLoader()
    assets=Promise.all(['listovi','mech','povrchy','bark','bark-n','ground','ground-n','gloves','gloves-n','letorosty','vrstva'].map(async name=>{
      const tex=await loader.loadAsync('./art/'+name+(['listovi','mech','povrchy','letorosty','vrstva'].includes(name)?'.webp':'.jpg'))
      if(name==='listovi'||name==='letorosty')tex.premultiplyAlpha=true
      if(name==='gloves')tex.colorSpace=T.SRGBColorSpace
      if(!['listovi','povrchy','letorosty'].includes(name))tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.anisotropy=name==='vrstva'?6:4
      return tex
    })).catch(e=>{assets=null;throw e})
  }
  return assets
}
export function preload(){handData().catch(()=>{});textures().catch(()=>{});scans().catch(()=>{});environment()}

// Combine each grove into a small number of indexed buffers, including all
// trunks, tapered roots and branches. Separate chunks let WebGL cull distant groves.
export class Batch {
  pos=[]; n=[]; uv=[]; tone=[]; faces=[]
  constructor(bark=false,leaves=false){if(bark)this.barkInfo=[];if(leaves)this.flex=[]}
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
    this.pos.push(x,y,z);this.n.push(nx,ny,nz);this.uv.push(u,v);this.tone.push(...t)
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
    if(this.flex){
      // UV resolution remains finer than 1/20 of a texel on the 3K map.
      const packed=(key,array,Type,n,scale)=>{
        const data=new Type(array.length)
        for(let i=0;i<array.length;i++)data[i]=Math.round(array[i]*scale)
        g.setAttribute(key,new T.BufferAttribute(data,n,true))
      }
      packed('uv',this.uv,Uint16Array,2,65535)
      packed('tone',this.tone,Uint8Array,3,102)
      packed('normal',this.n,Int8Array,3,127)
      g.setAttribute('flex',new T.Uint8BufferAttribute(this.flex,1,true))
    }else{
      for(const [name,array,size] of [['normal',this.n,3],['uv',this.uv,2],['tone',this.tone,3]])
        g.setAttribute(name,new T.Float32BufferAttribute(array,size))
    }
    if(this.barkInfo)g.setAttribute('barkInfo',new T.Uint8BufferAttribute(this.barkInfo,4,true))
    g.setIndex(this.faces)
    const m=new T.Mesh(g,material);m.matrixAutoUpdate=false;scene.add(m)
    return m
  }
}
// Fragments of gravel and chips of stone pressed into the worn tread.
export function gravel(scene,uniforms,world,patch){
  const rand=random(world.seed^0x9ba3),meshes=new Map()
  for(let i=0;i<(patch?16:14300);i++){
    const z=patch?patch.z+rand()-.5:rand()*116-58,x=patch?patch.x+rand()-.5:rand()*116-58,margin=pathDist(x,z)
    if(margin>.74||hypot(x,z)>58)continue
    for(let n=0,count=4+rand()*12;n<count;n++){
      const X=x+(rand()-.5)*.51,Z=z+(rand()-.5)*.48,k=floorTile(X,Z)
      if(!meshes.has(k))meshes.set(k,new Batch())
      const b=meshes.get(k),base=b.pos.length/3,sz=.004+.026*rand()**2
      const angle=rand()*TAU,wide=sz*(.42+.54*rand()),Y=height(X,Z)-.003,chip=.22+.33*rand()
      const c=[chip*(1+rand()*.21),chip,chip*(.74+.28*rand())]
      b.point(X,Y+sz*(.25+.49*rand()),Z,0,1,0,0,0,c)
      for(let j=0;j<6;j++){
        const a=j*TAU/6,l=cos(a)*sz*(.76+rand()*.38),w=sin(a)*wide
        const u=l*cos(angle)-w*sin(angle),v=l*sin(angle)+w*cos(angle)
        b.point(X+u,Y-.002,Z+v,u,sz*.59,v,0,0,c.map(ch=>ch*.53))
        b.faces.push(base,base+1+j,base+1+(j+1)%6)
      }
    }
  }
  const mat=shader('GRAVEL',uniforms)
  function floorTile(x,z){return Math.floor(x/16)+':'+Math.floor(z/16)}
  for(const b of meshes.values())b.mesh(mat,scene)
}
function terrain(scene,mat,trees){
  // Sample the heightfield once per grid point, with a one-point border for
  // normals. On the shared rim snap the fine edge to the outer mesh's chords.
  const meshes=[]
  for(let X=-120;X<120;X+=20)for(let Z=-120;Z<120;Z+=20){
    if(hypot(X+10,Z+10)>138)continue
    const fine=Math.max(Math.abs(X+10),Math.abs(Z+10))<60
    const b=new Batch(),n=fine?120:24,step=20/n,stride=n+3,H=new Float32Array(stride*stride)
    const bedding=forestFloor(trees,X,Z,n)
    for(let j=-1;j<=n+1;j++)for(let i=-1;i<=n+1;i++){
      H[(j+1)*stride+i+1]=height(X+i*step,Z+j*step)
    }
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const x=X+i*step,z=Z+j*step,k=(j+1)*stride+i+1
      let y=H[k]
      if(fine&&Math.abs(x)===60&&j%5)y=T.MathUtils.lerp(H[k-j%5*stride],H[k+(5-j%5)*stride],(j%5)/5)
      if(fine&&Math.abs(z)===60&&i%5)y=T.MathUtils.lerp(H[k-i%5],H[k+5-i%5],(i%5)/5)
      b.point(x,y,z,H[k-1]-H[k+1],2*step,H[k-stride]-H[k+stride],
        pathDist(x,z),moisture(x,z)+(clearing(x,z)<8?.36:0),bedding(j*(n+1)+i))
      if(i&&j){const q=j*(n+1)+i;b.quad(q,q-1,q-n-2,q-n-1)}
    }
    const mesh=b.mesh(mat,scene)
    mesh.geometry.setAttribute('stand',new T.BufferAttribute(bedding.stand,1,true))
    meshes.push(mesh)
  }
  return meshes
}
export function sapling(chunk,x,z,h,bearing,rnd,shade){
  const pine=area(x,z)==='borovice',y=height(x,z),b=pine?chunk.pine:chunk.fir
  const scale=pine?.22+h*.286:Math.min(.22+h*.286,.477*h),branches=27+Math.floor(h*12)
  const lean=(rnd()-.5)*.24,spread=.94+.2*sin(x*2+z),warm=.89+.16*cos(x+z*2)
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
  for(let i=0;i<branches;i++){
    // Keep the same four draws per branch so a new habit does not
    // relocate the next tree or any of the neighbouring saplings.
    const heading=rnd(),extent=rnd(),slope=rnd()
    const tier=Math.floor(i/6),spur=i%6===5
    const u=pine?i/branches:Math.min(.998,(tier*6+(spur?4.8:1.75)+.68*sin(tier*2.28+bearing))/branches)
    const az=bearing+(pine?i*2.39+.38*heading:tier*2.39+(i%6)*TAU/5+.58*heading+(spur?.72:0))
    const l=scale*spread*(.64+.66*extent)*(1.-u*.81)*(.94+.14*sin(u*25+bearing))*(spur&&!pine?.58:1)
    const rise=l*(pine?u*.69-.12-slope*.28:u*.42-.045-slope*.13),w=l*.51
    const py=y+h*(.12+.85*u+.012*sin(25*u+az))
    const tint=.92+u*.36+rnd()*.22
    const color=pine?[tint*.75,tint*.79,tint*.69]:[tint*.85*warm,tint*.95,tint*.92/warm]
    const base=stem((py-y+.04)/(h+.04))
    b.add('young',base,az,l,rise,w,-(pine?.087:.031)*l,.52*sin(az),color,.44*cos(az*2.3))
  }
  if(!pine){
    const leader=Math.min(.122*h,.235)
    b.add('young',stem(1.-leader/(h+.04)),bearing,.026*leader,
      leader*1.14,.28*leader,0,.1,[1.15,1.28,1.03])
  }
}
function understory(world,group,shade,rnd,posts){
  const obstacles=[...posts,...world.trees,...world.rocks,...world.finds.map(f=>({...f,r:f.scale*.24+.14})),{...start,r:2.9},{...sign,r:1.1}]
  // Natural regeneration in small groups rather than single evenly spaced firs.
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
      sapling(group(x,z),x,z,h,rnd()*TAU,rnd,shade)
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
export async function makeForest(canvas,world){
  const [[leaves,moss,surface,bark,barkN,ground,groundN,gloves,glovesN,shoots,fibreMap],library,hands]=await Promise.all([textures(),scans(),handData()])
  const {maps}=library
  if(!renderer)renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(67,1,.028,96)
  scene.environment=await environment();scene.environmentIntensity=.54
  const rnd=random(world.seed+336)
  const shade=makeShade(world)
  const uniforms={fibreMap:{value:fibreMap},bark:{value:bark},barkN:{value:barkN},ground:{value:ground},groundN:{value:groundN},shade:{value:shade.map},noiseMap:{value:grain()},moss:{value:moss},surface:{value:surface},time:{value:0},autumn:{value:Math.max(0,(world.month-8)/3)}}
  for(const name of ['trail','trail-n','needles','needles-n','oak',...barkScans.flatMap(k=>[k,k+'-n']),'litter'])uniforms[name.replace('-n','N')]={value:maps[name]}
  Object.assign(uniforms,{crownDepth:{value:null},crownMatrix:{value:new T.Matrix4()},sunMatrix:{value:new T.Matrix4()},sunDepth:{value:null},sunVector:{value:direction},sunPixel:{value:0}})
  uniforms.windStrength={value:0}
  uniforms.focusEye={value:new T.Vector3()}
  uniforms.reach={value:new T.Vector4(0,0,0,0)}
  uniforms.pressLeft={value:new T.Vector3(0,-100,0)}
  uniforms.pressRight={value:new T.Vector3(0,-100,0)}
  const mats={wood:shader('WOOD',uniforms),fir:shader('TIPS',uniforms,shoots),pine:shader('TIPS',uniforms,shoots),crown:shader('LEAF',uniforms,leaves),ground:shader('GROUND',uniforms)}
  sky(scene,uniforms)
  const groves=terrain(scene,mats.ground,world.trees)
  const chunks={}
  function group(x,z){
    const key=Math.floor(x/16)+':'+Math.floor(z/16)
    if(chunks[key])return chunks[key]
    const crown=new Batch(false,true)
    crown.fir=new Sprigs(false);crown.pine=new Sprigs(true)
    return chunks[key]={wood:new Batch(true),fir:crown.fir,pine:crown.pine,crown}
  }
  // Convert one stand at a time. This bounds the temporary JS arrays, and
  // culling is always per whole stand, never a trunk separate from its crown.
  function flush(){
    for(const [k,chunk] of Object.entries(chunks)){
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
      delete chunks[k]
    }
  }
  const matsMoss=mossBeds(scene,uniforms,library,world.seed),site=rhizosphere(world,matsMoss)
  const duff=forestDuff(scene,world,uniforms)
  const cones=debris(scene,world,uniforms)
  const route=trailFurniture(scene,world,shade,maps,uniforms)
  const stands=new Map(),fungi=brackets(world.seed)
  for(const t of world.trees){
    const key=Math.floor(t.x/16)+':'+Math.floor(t.z/16)
    if(!stands.has(key))stands.set(key,[])
    stands.get(key).push(t)
  }
  for(const stand of stands.values()){
    for(const t of stand){
      const {wood,crown,fir,pine}=group(t.x,t.z)
      crown.baseY=t.y
      const rings=addTree(t,wood,crown,fir,random(world.seed^Math.imul(t.index+1,74287)),uniforms.autumn.value,shade,pine,site)
      route.onTree(t,rings,wood)
      duff.addTree(t,rings[0])
      fungi.onTree(t,rings)
    }
    flush()
  }
  const objects=landscape(scene,world,shade,uniforms,library,route.posts)
  fungi.onWood(objects.hosts)
  const shelves=fungi.mesh(scene,uniforms)
  understory(world,group,shade,rnd,route.posts)
  sticks(world,group,shade);litter(scene,world,uniforms)
  flush()
  const scrub=thicket(scene,world,shade,uniforms)
  objects.move(start,true);cones.move(start)
  const canopyTarget=sunlight(renderer,scene,uniforms)
  horizon(group,world,random(world.seed^3789))
  flush()
  for(const m of groves){
    if(!m.geometry.boundingBox)m.geometry.computeBoundingBox()
    // Leave room for swaying tips and the subpixel offsets of the photo lens.
    m.geometry.boundingBox.expandByScalar(.26)
  }
  const frustum=new T.Frustum(),viewProjection=new T.Matrix4()
  function cull(){
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const m of groves){
      const box=m.geometry.boundingBox
      m.visible=frustum.intersectsBox(box)&&box.distanceToPoint(camera.position)<80
    }
  }
  const animals=wildlife(scene,world,uniforms,objects.obstacles)
  gravel(scene,uniforms,world)
  scene.fog=new T.FogExp2(0x9ba39e,.022)
  scene.add(new T.HemisphereLight(0xf3f7ff,0x857754,.95))
  const sun=new T.DirectionalLight(0xffe5bf,1.81);sun.position.copy(direction);scene.add(sun)
  const spores=pollen(scene,rnd)
  // Zero colour only attenuates the floor, even in the darkest shade.
  // Fade before the plane meets a slope so it cannot leave a clipped decal.
  const shadowMat=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`varying vec2 offset;
      void main(){
        offset=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 offset;
      void main(){
        gl_FragColor=vec4(0.,0.,0.,.61*(1.-smoothstep(.0,.82,length(offset))));
      }`})
  const plane=new T.PlaneGeometry(.156,.18).rotateX(-PI*.5)
  const fruit=orchard(scene,world,random(world.seed^941328),plane,shadowMat,uniforms)
  const cover=localCover(scene,world,uniforms,true)
  grass(scene,world,uniforms)
  const groundChunks=scene.children.filter(m=>m.userData.drawDistance)
  const gear=equipment(scene,gloves,glovesN,hands,uniforms),lens=macroLens(renderer,uniforms,world.trees),shadows=closeShadows(scene,sun,renderer)
  // Pay the cost of the shadow/deformation programs while the loading
  // screen is up. The first reach must not pause to compile a glove shader.
  const warmup=new T.WebGLRenderTarget(48,32)
  gear.root.visible=true;gear.root.position.set(start.x,2,start.z-.48)
  gear.left.position.set(-.06,.02,.02);gear.right.position.set(.03,0,0)
  camera.position.set(start.x,2,start.z);camera.updateMatrixWorld()
  shadows.on(start)
  const hidden=[]
  for(const node of scene.children)if(node!==gear.root&&!node.isLight&&node.visible){
    hidden.push(node);node.visible=false
  }
  renderer.setRenderTarget(warmup);renderer.render(scene,camera)
  renderer.setRenderTarget(null);warmup.dispose()
  for(const node of hidden)node.visible=true
  shadows.off();gear.root.visible=false
  let w,h,ratio,harvest,photoTime
  function resize(quality=1){
    const width=canvas.clientWidth||innerWidth,hh=canvas.clientHeight||innerHeight
    const density=Math.min(Math.max(1,devicePixelRatio),1.7,Math.sqrt(2350000/(width*hh)))*quality
    if(w===width&&h===hh&&ratio===density)return
    w=width;h=hh;ratio=density
    renderer.setPixelRatio(density);renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.fov=w<h?74:67;camera.updateProjectionMatrix()
  }
  const selector=sight(fruit.items,camera,lens.unobscured)
  return {
    obstacles:[...objects.obstacles,...route.posts],
    beginPick(f,player){objects.closeTo(player,f);shadows.on(f);harvest=picking(gear,fruit.items[f.index],f,player)},
    endPick(){if(harvest){objects.closeTo(camera.position);harvest.end();
      thumbPad.set(0,-100,0);thumbJoint.copy(thumbPad)
      uniforms.reach.value.w=0;uniforms.pressRight.value.set(0,-100,0);uniforms.pressLeft.value.set(0,-100,0);shadows.off();harvest=null;camera.fov=w<h?74:67;camera.updateProjectionMatrix()}},
    render(player,time,quality,progress=0,wind=windAt(time)){
      resize(player.photo?Math.max(1,quality):quality)
      const {x,y,z,yaw,pitch}=player
      camera.position.set(x,y,z)
      uniforms.focusEye.value.copy(camera.position)
      for(const m of shelves)m.visible=m.geometry.boundingBox.distanceToPoint(camera.position)<21.5
      cover.move(player);objects.move(player);scrub.move(player);matsMoss.move(player);duff.move(player);cones.move(player)
      for(const m of groundChunks){
        const {leafSplit,drawDistance}=m.userData
        m.visible=leafSplit?selectLeaves(m.geometry,player,leafSplit,drawDistance):m.geometry.boundingBox.distanceToPoint(camera.position)<drawDistance
      }
      camera.rotation.set(pitch,-yaw,0,'YXZ')
      if(player.photo){photoTime??=time;time=photoTime}else photoTime=undefined
      uniforms.time.value=time
      uniforms.windStrength.value=player.photo?windAt(time):wind
      spores.position.set(.66*sin(time*.27),.42*sin(time*.53),.36*cos(time*.46))
      animals.move(player,time,!!harvest)
      fruit.move(player)
      if(harvest){
        const optics=harvest.update(progress,camera,time)
        shadows.fade(optics.amount)
        const base=gear.root.position
        uniforms.reach.value.set(base.x,base.y,base.z,optics.amount)
        uniforms.focusEye.value.copy(camera.position)
        gear.root.updateMatrixWorld(true)
        gear.contact(thumbPad,thumbJoint)
        for(const [hand,pos,offset] of [[gear.left,uniforms.pressLeft.value,-.068],[gear.right,uniforms.pressRight.value,.062]]){
          if(!hand.visible){pos.set(0,-100,0);continue}
          pos.set(offset,.013,.012).applyQuaternion(hand.quaternion).add(hand.position).applyMatrix4(gear.root.matrixWorld)
        }
        cull()
        lens.render(scene,camera,optics)
      }else{
        const field=w<h?74:67
        const angle=player.photo?2*Math.atan(Math.tan(field*PI/360)/player.zoom)*180/PI:field
        if(Math.abs(camera.fov-angle)>.0001){camera.fov=angle;camera.updateProjectionMatrix()}
        gear.root.visible=!!player.knife&&!player.photo
        if(player.knife){
          gear.root.rotation.copy(camera.rotation)
          gear.root.position.copy(camera.position)
          gear.left.visible=false
          const hand=gear.right
          hand.visible=true
          holdKnife(hand,camera.aspect,time)
        }
        cull()
        lens.render(scene,camera,player.photo?{focus:-1,amount:Math.min(.83,(player.zoom-1)*.32)}:{focus:.38,amount:0})
      }
    },
    target:selector.at,
    aimAt:selector.aimAt,
    dispose(){
      route.dispose();duff.dispose();cones.dispose();matsMoss.dispose();animals.dispose();fruit.dispose()
      const mats=new Set()
      scene.traverse(m=>{if(!m.userData.shared)m.geometry?.dispose();if(m.material)for(const mat of [m.material].flat())mats.add(mat)})
      mats.forEach(m=>{if(m.map!==gloves)m.map?.dispose();m.dispose()})
      objects.dispose();scrub.dispose();canopyTarget.dispose();lens.dispose();shadows.dispose();shade.map.dispose();uniforms.noiseMap.value.dispose()
      shadowMat.dispose();plane.dispose()
      scene.clear()
    }
  }
}
