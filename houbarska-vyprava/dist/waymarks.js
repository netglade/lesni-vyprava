import * as T from './vendor/three.module.min.js'
import {trail,cross,loopRadius,radius,sign,start,random,distance,elevation} from './ecology.js'
import {beam,timberMaterial,timberRelief} from './timber.js'
import {clearLine} from './walk.js'

const {sin,cos,atan2,abs,hypot,PI}=Math
const loop=(x,z)=>hypot(x,z)-loopRadius(atan2(z,x))
const transverse=(x,z)=>z-cross(x)
function junction(from,to,path){
  const south=path(trail(to),to)>0
  for(let i=0;i<20;i++){
    const z=(from+to)/2
    if((path(trail(z),z)>0)===south)to=z
    else from=z
  }
  return {x:trail(to),z:to,path}
}
const junctions=[junction(-radius,-35,loop),junction(-1,10,transverse),junction(35,radius,loop)]

// Pick the first clearly visible trunk on the outgoing leg, looking back
// towards the junction. The two directions need different trees.
export function waymarks(world){
  const marks=[]
  for(const from of junctions)for(const direction of [-1,1]){
    let host,score=Infinity
    const side=Math.sign(from.path(trail(from.z+direction),from.z+direction))
    for(const t of world.trees){
      const along=(t.z-from.z)*direction,margin=abs(t.x-trail(t.z))
      if(along<2||along>8||margin>2.75||t.r<.15||hypot(t.x,t.z)>radius||
         side*from.path(t.x,t.z)<Math.max(1.7,margin*1.35))continue
      const cost=margin+abs(along-4)*.43-1.6*t.r
      if(cost<score&&clearLine(from,t,world.trees,.22)){host=t;score=cost}
    }
    // Some expeditions have a gap on the verge. Use a short waypost
    // there without moving any trees, rocks or saved finds.
    if(!host){
      for(const d of [4,3.5,4.5,5,3,5.5,6])for(const offset of [-1,1]){
        const z=from.z+direction*d,x=trail(z)+offset,p={x,z,r:.1}
        if(side*from.path(x,z)<1.3)continue
        // Rank imperfect sites too, so even a crowded verge keeps its mark.
        const cost=abs(d-4)+.12*distance(from,p)
          + (clearLine(from,p,world.trees,.25)?0:10)
          + (world.rocks.some(r=>distance(p,r)<r.r+.17)?100:0)
          + (world.finds.some(f=>distance(p,f)<.36)?1000:0)
        if(cost<score){host=p;score=cost}
      }
    }
    marks.push({from,host})
  }
  return marks
}

function canvasTexture(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
}

// The same three brush strokes and pigments as the title emblem.
function blaze(p){
  const rnd=random(731)
  for(let i=0;i<3;i++){
    const y=7+73*i
    p.fillStyle=i===1?'#c73d2b':'#ece7d7'
    for(let x=8;x<248;x++){
      const drift=1.6*sin(.037*x+3*i)+.6*sin(.18*x)+2*rnd()
      p.fillRect(x,y+drift,1,57+4*rnd())
    }
    for(let j=0;j<110;j++){
      p.globalAlpha=rnd()*.68
      p.fillRect(4+rnd()*8,y+rnd()*59,236+rnd()*8,1.2)
    }
    p.globalAlpha=1
  }
  p.globalCompositeOperation='destination-out'
  for(let i=0;i<55;i++){
    const u=rnd()*256,v=rnd()*224
    for(let j=0;j<20;j++){
      p.globalAlpha=.22+rnd()*.74
      p.fillRect(u+rnd()*7,v+rnd()*13,1+rnd()*3,1+6*rnd())
    }
  }
  for(let i=0;i<1700;i++){
    p.globalAlpha=.12+.48*rnd()
    p.fillRect(rnd()*256,rnd()*224,rnd()*2,1+rnd()**3*9)
  }
}

// Follow the lean of the stem at eye level, even on a steep verge.
function markCentre(t,rings,angle){
  const y=t.y+1.49
  const i=rings.findIndex(row=>row[0].y>=y)
  const centre=row=>row.reduce((sum,v)=>sum.add(v),new T.Vector3()).divideScalar(row.length)
  const a=centre(rings[i-1]),b=centre(rings[i])
  a.lerp(b,(y-a.y)/(b.y-a.y))
  return new T.Vector4(a.x,y,a.z,angle)
}

function enamel(p,holes){
  const {width:w,height:h}=p.canvas
  p.fillStyle='#e3dfce';p.fillRect(0,0,w,h)
  p.strokeStyle='#635e50';p.lineWidth=4
  p.strokeRect(12,12,w-24,h-24)
  p.fillStyle='#25251f';p.textBaseline='middle';p.textAlign='center'
  p.font='bold 146px Arial, sans-serif'
  p.fillText('U TŘÍ SMRKŮ',w/2,h*.54,w*.83)
  weatherMetal(p,random(984),holes)
}

function weatherMetal(p,rnd,holes){
  const {width:w,height:h}=p.canvas
  const shade=p.createLinearGradient(0,0,0,h)
  shade.addColorStop(0,'#39260fc2');shade.addColorStop(.095,'#55381c20')
  shade.addColorStop(.64,'#79562600');shade.addColorStop(.93,'#5d482b13');shade.addColorStop(1,'#392e20a3')
  p.fillStyle=shade;p.fillRect(0,0,w,h)
  function stain(x,y,r,colour){
    const g=p.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,colour);g.addColorStop(1,'#67421a00')
    p.fillStyle=g;p.fillRect(x-r,y-r,2*r,2*r)
  }
  for(let i=0;i<450;i++)stain(rnd()*w,rnd()*h,4+rnd()**2*65,i%3?'#59452d15':'#f8f6df25')
  for(const [x,y] of holes){
    stain(x,y,33,'#71390beb')
    for(let i=0;i<35;i++)stain(x+9*rnd()-4,y+rnd()**2*65,2+rnd()*8,'#723d1629')
  }
  for(let i=0;i<260;i++){
    const x=rnd()*w,y=rnd()>.5?rnd()**4*24:h-rnd()**4*23
    for(let j=0;j<9;j++){
      p.fillStyle=rnd()>.55?'#70432085':'#3e352bb8'
      p.fillRect(x+12*rnd(),y+5*rnd(),rnd()*6,rnd()*4)
    }
  }
  for(let i=0;i<7400;i++){
    p.fillStyle=rnd()<.48?'#3b321d36':'#fff9dc52'
    p.fillRect(rnd()*w,rnd()*h,1+rnd()*2,rnd()*2)
  }
}

export function trailFurniture(scene,world,shade,maps,uniforms,seed=367){
  const rnd=random(seed),targets=new Map(),posts=[],frames=[]
  const relief=timberRelief(maps['tramy-n'])
  const wood=timberMaterial(maps,uniforms,canvasTexture(256,224,blaze))
  const metal=new T.MeshStandardMaterial({color:0x49392c,metalness:.61,roughness:.68})
  function put(parent,geometry,mat,x,y,z,angle=0){
    const part=new T.Mesh(geometry,mat)
    part.position.set(x,y,z);part.rotation.z=angle;parent.add(part)
    return part
  }
  function frame(at,from){
    const group=new T.Group()
    group.position.set(at.x,elevation(at.x,at.z),at.z)
    group.rotation.y=atan2(from.x-at.x,from.z-at.z)
    frames.push(group);scene.add(group);shade.shadow(at.x,at.z,.43,.83)
    return group
  }
  function plank(parent,w,h,d,x,y,z,angle=0,tone=1,mark=0){
    const g=beam(w,h,d,mark?(seed===367?.012:seed%1000/1000):rnd(),relief,!!mark)
    const {position}=g.attributes,finish=[]
    for(let i=0;i<position.count;i++){
      const X=position.getX(i),Y=position.getY(i),Z=position.getZ(i)
      const level=y+X*sin(angle)+Y*cos(angle)
      let light=tone
      if(mark){
        const soil=T.MathUtils.smoothstep(level+.018*sin(Y*77+Z*32),0,.41)
        light*=.69+.31*soil
        // Contact shade below the hood and behind the metal mounting strip.
        if(mark>1.3){
          light*=1-.37*T.MathUtils.smoothstep(level,1.98,2.29)
          if(Z>0)light*=1-.36*Math.exp(-((level-1.955)**2)/.018)
        }
      }
      finish.push(light,-Y/.14,(level-mark)/.136,mark?Z:-1)
    }
    g.setAttribute('finish',new T.Float32BufferAttribute(finish,4))
    return put(parent,g,wood,x,y,z,angle)
  }
  function pole(group,h,mark){
    plank(group,h+.18,.164,.164,0,(h-.18)/2,0,PI/2,1,mark)
  }
  const head=frame(sign,start)
  pole(head,2.265,1.43)
  plank(head,.41,.068,.084,0,2.235,.018,0,.76).rotation.y=PI/2
  const steel=new T.MeshStandardMaterial({color:0x70695b,metalness:.37,roughness:.82})
  const back=new T.MeshStandardMaterial({metalness:.24,roughness:.84,map:canvasTexture(768,220,p=>{
    p.fillStyle='#968f7f';p.fillRect(0,0,768,220)
    weatherMetal(p,random(437),[])
  })})
  const panel=new T.Group()
  head.add(panel);panel.position.set(0,1.955,.106);panel.rotation.z=-.009
  const w=.664,h=.202,W=1152,H=350
  const holes=[[W/2,25],[W/2,H-25]]
  const face=new T.MeshStandardMaterial({roughness:.79,map:canvasTexture(W,H,p=>enamel(p,holes))})
  // Only the front cap carries the name. The back is plain weathered zinc.
  const plate=new T.BoxGeometry(w,h,.011)
  put(panel,plate,[back,back,back,back,face,back],0,0,.0055)
  put(panel,new T.BoxGeometry(.061,h+.023,.028),steel,0,0,-.014)
  for(const [,v] of holes){
    put(panel,new T.CylinderGeometry(.0065,.008,.005,12),metal,0,(.5-v/H)*h,.013).rotation.x=PI/2
  }
  const nails=new T.InstancedMesh(new T.CylinderGeometry(.0036,.0038,.009,10),metal,12)
  head.add(nails)
  for(const s of [-1,1]){
    const slope=.458
    for(const z of [-.118,.165])plank(head,.49,.044,.058,s*.21,2.161,z,-s*slope,.81)
    for(let j=0;j<6;j++){
      const z=-.165+j*.076
      plank(head,.515+rnd()*.012,.029,.074,s*.225,2.199+rnd()*.003,z,-s*slope,.89+rnd()*.15)
      const nail=new T.Matrix4().makeRotationZ(-s*slope).setPosition(s*.405,2.126,z)
      nails.setMatrixAt(j+(s>0?6:0),nail)
    }
  }
  plank(head,.488,.029,.059,0,2.327,.025,0,.94).rotation.y=PI/2
  for(const {from,host} of waymarks(world)){
    if(host.index!==undefined)targets.set(host,atan2(from.x-host.x,from.z-host.z))
    else{
      posts.push(host)
      pole(frame(host,from),1.46,1.29)
    }
  }
  // Bake each fixture into one buffer in world coordinates, so it casts
  // a shadow in the forest's static sun pass like the surrounding trees.
  for(const group of frames){
    group.updateMatrixWorld()
    const boards=group.children.filter(part=>part.material===wood)
    const merged=new T.BufferGeometry()
    for(const part of boards)part.geometry.applyMatrix4(part.matrixWorld)
    let count=0
    const index=[]
    for(const {geometry} of boards){
      for(const i of geometry.index.array)index.push(i+count)
      count+=geometry.attributes.position.count
    }
    merged.setIndex(index)
    for(const [key,attr] of Object.entries(boards[0].geometry.attributes)){
      const data=new Float32Array(count*attr.itemSize)
      let offset=0
      for(const {geometry} of boards){
        const values=geometry.attributes[key].array
        data.set(values,offset);offset+=values.length
      }
      merged.setAttribute(key,new T.BufferAttribute(data,attr.itemSize))
    }
    group.remove(...boards)
    const boardsMesh=new T.Mesh(merged,wood)
    group.userData.boards=boardsMesh
    scene.add(boardsMesh)
  }
  return {posts,frames,dispose:()=>nails.dispose(),onTree(t,rings,wood){
    if(targets.has(t))(wood.marks??=[]).push(markCentre(t,rings,targets.get(t)))
  }}
}

export {markCentre}
