import * as T from './vendor/three.module.min.js'
import {mushroom,cutBase} from './mushrooms.js'
import {scans,material as scanMaterial,barkScans} from './details.js'
import {textures,Batch,sapling,gravel} from './forest.js'
import {environment} from './reflection.js'
import {handData} from './glove.js'
import {equipment,knife} from './harvest.js'
import {weaveBasket,willowSkin,arrangeFinds} from './basket.js'
import {animalStudy} from './wildlife.js'
import {bracketStudy} from './brackets.js'
import {shoots,material as shootMaterial} from './thicket.js'
import {forestFinish} from './fruit-light.js'
import {sticks,litter} from './features.js'
import {localCover,grass} from './groundcover.js'
import {duffStudy} from './duff.js'
import {debrisStudy} from './debris.js'
import {trailFurniture,markCentre} from './waymarks.js'
import {mossBeds} from './epiphytes.js'
import {elevation,random} from './ecology.js'
import {addTree} from './trees.js'
import {horizonTree} from './horizon.js'
import {rhizosphere} from './roots.js'
import {Sprigs} from './conifers.js'
import {shader,grain} from './light.js'
import {scanVariants} from './model-catalog.js'

const V=(...xyz)=>new T.Vector3(...xyz)
const shade={shadow(){}}
const value=v=>({value:v})
const baseMaps=['listovi','mech','povrchy','bark','bark-n','ground','ground-n','gloves','gloves-n','letorosty','vrstva']
export async function library(){
  const [images,lib,hands,env]=await Promise.all([textures(),scans(),handData(),environment()])
  scanVariants(lib.models)
  const maps={...lib.maps,...Object.fromEntries(images.map((tex,i)=>[baseMaps[i],tex]))}
  const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
  white.needsUpdate=true
  const shared={noiseMap:value(grain()),shade:value(white),sunDepth:value(white),crownDepth:value(white),
    sunPixel:value(1),sunMatrix:value(new T.Matrix4().makeScale(0,0,0)),crownMatrix:value(new T.Matrix4().makeScale(0,0,0)),
    sunVector:value(V(-.48,.76,.44).normalize()),time:value(0),windStrength:value(0),bark:value(maps.bark),barkN:value(maps['bark-n']),
    ground:value(maps.ground),groundN:value(maps['ground-n']),surface:value(maps.povrchy),moss:value(maps.mech),fibreMap:value(maps.vrstva)}
  for(const key of ['trail','trail-n','needles','needles-n','litter','oak',...barkScans.flatMap(k=>[k,k+'-n'])])
    shared[key.replace('-n','N')]=value(maps[key])
  return {maps,models:lib.models,shared,hands,env}
}

// Use the forest's world-space shaders. Move the camera around the specimen,
// leaving the ground coordinates, attachment points and texture mapping intact.
function treeModel(root,e,v,seed,u,lib){
  const rnd=random(seed),type=e.type||'smrk',x=type==='borovice'?20:-5,z=type==='borovice'?11:12
  const y=elevation(x,z),young=v===1,far=v===3,small=v===2&&['smrk','borovice'].includes(type)
  const h=young?4.2+4.5*rnd():12+5*rnd()+(type==='smrk'?2:0)
  const r=young?.072+.084*rnd():(.22+.16*rnd())*(type==='briza'?.72:type==='dub'?1.18:1)
  const t={x,y,z,h,r,type,index:0},wood=new Batch(true),crown=new Batch(false,true)
  const fir=crown.fir=new Sprigs(false),pine=crown.pine=new Sprigs(true)
  const chunk={wood,crown,fir,pine}
  if(!far)crown.baseY=y
  const season=u.autumn.value=v===2&&!small?1:0
  let mark
  if(small)sapling(chunk,x,z,1.3+2*rnd(),rnd()*6.28,rnd,shade)
  else if(far)horizonTree(chunk,x,z,102,type,h,r,season,rnd)
  else{
    const moss=mossBeds(root,u,lib,seed)
    const site=rhizosphere({trees:[t],finds:[]},moss)
    const rings=addTree(t,wood,crown,fir,rnd,season,shade,pine,site)
    if(e.id==='post')mark=markCentre(t,rings,0)
    root.userData.moss=moss
  }
  const trunk=shader('WOOD',u)
  if(mark){trunk.defines.WAYMARKS=1;trunk.uniforms.marks=value([mark])}
  wood.mesh(trunk,root)
  if(mark){
    root.userData.focus=V(mark.x,mark.y,mark.z+r)
    root.userData.span=.68
    return
  }
  crown.mesh(shader('LEAF',u,lib.maps.listovi),root)
  for(const b of [pine,fir])if(b.groups.size)b.flush(shader('TIPS',u,lib.maps.letorosty),root,[])
  root.userData.moss?.move({x,z})
  root.userData.base=V(x,y,z)
}

function swatch(id,v,rnd,u){
  // One square metre sampled with controlled deposition, moisture and path
  // distance. Regeneration changes the sampled part of the continuous terrain.
  const [broad,fir,pine,wet,stand]={
    litter:[1,0,0,.32,.6],firbed:[0,1,0,.18,.96],pinebed:[0,0,1,.34,.7],
    mossbed:[0,.95,0,.95,.8],trail:[0,0,0,.39,0],soil:[.08,0,0,.37,0]
  }[id]
  const x=rnd()*66-33,z=rnd()*66-33
  const geo=new T.PlaneGeometry(1,1,16,16).rotateX(-Math.PI/2).translate(x,0,z)
  const {position,uv,normal}=geo.attributes,tones=[],density=[]
  for(let i=0;i<position.count;i++){
    const X=position.getX(i),Z=position.getZ(i)
    position.setY(i,elevation(X,Z))
    normal.setXYZ(i,elevation(X-.05,Z)-elevation(X+.05,Z),.1,elevation(X,Z-.05)-elevation(X,Z+.05))
    uv.setXY(i,id==='trail'?Math.abs(X-x):2,wet)
    tones.push(broad,fir,pine);density.push(stand)
  }
  geo.setAttribute('tone',new T.Float32BufferAttribute(tones,3))
  geo.setAttribute('stand',new T.Float32BufferAttribute(density,1))
  u.autumn.value=[0,1/3,1][v]
  return new T.Mesh(geo,shader('GROUND',u))
}
function instance(geo,mat,color,gain){
  const obj=new T.InstancedMesh(geo,mat,1)
  obj.setMatrixAt(0,new T.Matrix4().makeScale(1,gain,1))
  obj.setColorAt(0,color)
  return obj
}
export function buildModel(lib,e,v,seed){
  const {id,group}=e,{maps,models}=lib,rnd=random(seed),root=new T.Group()
  const u={...lib.shared,focusEye:value(V()),pressLeft:value(V(0,-100,0)),pressRight:value(V(0,-100,0)),reach:value(new T.Vector4(0,0,0,0)),autumn:value(1/3)}
  if(group==='fungi'){
    const state=e.states[v],cover=['pine','fir'].includes(state)?{needles:true,pine:state==='pine',angle:rnd()*6.28}:null
    root.add(state==='base'?cutBase({id,variant:seed,condition:'normal'}):mushroom(id,seed,state,true,state==='picked',cover))
    if(state==='forest'){
      const finish=root.userData.finish=forestFinish(u)
      finish.apply(root.children[0].children[0],{variant:seed})
    }
  }else if(group==='trees'||id==='post'&&v)treeModel(root,e,group==='trees'?v:0,seed,u,lib)
  else if(group==='animals'){
    const phase=e.bird?[0,.25,.75][v]:[.06,.43,.84,.06][v]
    const variation=seed?(rnd()-.5)*.24:0
    animalStudy(root,u,id,phase+(e.bird&&!v?0:variation),v===3?1:0,variation)
  }
  else if(group==='brackets')root.add(bracketStudy(id,seed,v?(id==='turkey'?7:3):1,u))
  else if(e.scan){
    const src=models[id][e.lod?Math.floor(v/2):v],geo=e.lod&&v%2?src.far:src.near
    const light=({fern:1.04,sorrel:1.16,grass:1.36,twig:1.06,block:.98}[id]||1)*(.87+.22*rnd()),warm=(rnd()-.5)*.24
    const gain=id==='block'?.71+.52*rnd():id==='grass'?.71+.53*rnd():id==='fern'?.8+.4*rnd():1
    const obj=instance(geo,scanMaterial(id,u,maps),new T.Color(1+warm,1,1-warm).multiplyScalar(light),gain)
    root.userData.scan={light,warm,gain}
    obj.userData.shared=true;root.add(obj)
  }else if(['sapling','bilberry','tuft'].includes(id)){
    const geo=shoots(id==='tuft'?'grass':id,seed+v*11393)
    root.add(instance(geo,shootMaterial(u,8,13,id),new T.Color(1,1,.98),.85+.29*rnd()))
  }else if(id==='blades'){
    grass(root,{seed,trees:[],finds:[]},{map:u.shade.value},true)
  }else if(id==='windfall'){
    const wood=new Batch(true),trees=v?[{x:-18,z:-15,r:.29}]:[]
    sticks({seed,trees,rocks:[],finds:[]},()=>({wood}),shade,v?'branch':'stick')
    wood.mesh(shader('WOOD',u),root)
  }else if(id==='leaf'&&v)litter(root,{seed,month:10},u,true)
  else if(id==='patch'){
    const f={x:-42,z:-20,host:'briza',variant:seed,scale:1}
    if(v)u.pressLeft.value.set(f.x+.11,elevation(f.x,f.z),f.z)
    localCover(root,{finds:[f],trees:[],month:9},u).move(f)
  }else if(id==='cushion'){
    const moss=root.userData.moss=mossBeds(root,u,lib,seed)
    moss.add(V(),V(0,1,0),.122,.94);moss.move({x:0,z:0})
  }else if(e.ground)root.add(swatch(id,v,rnd,u))
  else if(id==='gravel')gravel(root,u,{seed},{x:0,z:25})
  else if(['spray','flake','cone'].includes(id))root.add(debrisStudy(['spray','flake','cone'].indexOf(id),!!v,seed,u))
  else if(['leaf','needles','fragment','stick','sedge'].includes(id))root.add(duffStudy(id==='stick'?'twig':id,seed,!!v,u))
  else if(id==='basket'){
    const map=willowSkin()
    root.add(new T.Mesh(weaveBasket(seed),new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00115,roughness:.59,vertexColors:true,side:T.DoubleSide})))
    if(v)root.add(arrangeFinds(['babka','smrk','liska','klouzek','hnedy','kozak'].map((id,i)=>({id,variant:seed+i,condition:'normal',scale:1,taken:true}))))
  }else if(id==='knife')knife(root,seed).scale.setScalar(.001)
  else if(id==='glove'){
    const rig=equipment(root,maps.gloves,maps['gloves-n'],lib.hands)
    rig.root.visible=true;rig.left.visible=v!==0;rig.right.visible=!v
    rig.left.rotation.y=Math.PI
    rig.grip(v===3?35+14*rnd():1+12*rnd(),v===1?.7+.3*rnd():.23*rnd(),rnd())
    root.userData.hand=(v?rig.other:rig.hand).getWorldPosition(V())
  }else if(id==='sign'||id==='post'){
    const route=trailFurniture(root,{trees:[],rocks:[],finds:[]},shade,maps,u,seed??367)
    const frame=route.frames[id==='sign'?0:1]
    for(const node of root.children)node.visible=node===frame||node===frame.userData.boards
    root.userData.yaw=frame.rotation.y+.18
  }else throw Error('Neznámý model '+id)
  root.updateMatrixWorld(true)
  const box=new T.Box3()
  let triangles=0
  root.traverseVisible(node=>{
    if(!node.geometry)return
    // Count the entire specimen, even when zoom has culled its crown or roots.
    const g=node.geometry,instances=node.isInstancedMesh?node.count:g.instanceCount??1
    const indexCount=g.index?.count??g.attributes.position.count
    const elements=Array.isArray(node.material)?g.groups.reduce((n,part)=>n+part.count,0):indexCount
    triangles+=instances*elements/3
    if(node.isInstancedMesh){node.computeBoundingBox();box.union(node.boundingBox.clone().applyMatrix4(node.matrixWorld))}
    else{
      if(!node.geometry.boundingBox)node.geometry.computeBoundingBox()
      box.union(node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld))
    }
  })
  if(box.isEmpty())throw Error('Prázdná geometrie '+id)
  const size=box.getSize(V()),center=box.getCenter(V())
  const span=root.userData.span||Math.max(size.x,size.y,size.z)
  if(e.ground)root.userData.margin=1.46
  else if(e.bird)root.userData.margin=1.18
  const focus=root.userData.focus||center
  return {root,focus,span,size,triangles,yaw:root.userData.yaw??(e.ground?.36:group==='animals'?.47:-.28),angle:e.angle??(e.bird?.54:.21)}
}

export function releaseModel(model){
  const {root}=model,materials=new Set()
  root.userData.moss?.dispose()
  root.userData.finish?.dispose()
  root.traverse(node=>{
    if(node.isInstancedMesh)node.dispose()
    if(node.geometry&&!node.userData.shared)node.geometry.dispose()
    if(node.material)for(const m of [node.material].flat())materials.add(m)
  })
  for(const m of materials){
    // Mushroom skin and the file-backed maps are shared across studies.
    if(m.userData.mushroomSurface)continue
    for(const t of [m.map,m.bumpMap,m.uniforms?.paint?.value])if(t?.isCanvasTexture||t?.isDataTexture)t.dispose()
    m.dispose()
  }
  root.removeFromParent()
}
