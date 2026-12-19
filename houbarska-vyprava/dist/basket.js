import * as T from './vendor/three.module.min.js'
import {random} from './ecology.js'
import {mushroom} from './mushrooms.js'
import {environment} from './reflection.js'

const {PI,sin,cos,min,max,sqrt,abs,hypot,floor,round}=Math
const TAU=2*PI,V=(x,y,z)=>new T.Vector3(x,y,z),up=V(0,1,0)
const clamp=(x,low,high)=>min(high,max(low,x))
const baseX=.201,baseZ=.126,rimX=.246,rimZ=.167,lip=.139,bottom=.014
const visibleCount=12
const ellipse=(a,r,s,y)=>V(r*cos(a),y,s*sin(a))

// One indexed mesh for all the willow rods. Sweep an elliptical section along
// each path, varying strip thickness, bark, exposed face and local curvature.
export function weaveBasket(seed=81082){
  const p=[],col=[],uv=[],ix=[],rnd=random(seed)
  const palette=[0xbb824a,0xd19c63,0xac6d38,0xc1894d,0xc98d52,0xa36b3d,0xd3a367]
  const willow=()=>palette[floor(rnd()*palette.length)]
  const tan=V(),a=V(),b=V(),q=V()
  function rod(curve,guide,n,w,h,hex,shade,sides=7,loop=false){
    const from=p.length/3,wood=new T.Color(hex),v=rnd(),hue=rnd()*50
    const path=Array.from({length:n+1},(_,i)=>curve(i/n))
    let distance=rnd()
    for(let i=0;i<=n;i++){
      const centre=path[i],t=i/n
      tan.subVectors(path[i===n?loop?1:n:i+1],path[i===0?loop?n-1:0:i-1]).normalize()
      a.crossVectors(tan,guide(t)).normalize()
      b.crossVectors(tan,a).normalize()
      if(i)distance+=centre.distanceTo(path[i-1])
      const variance=.96+.035*sin(111*distance+hue)+.025*cos(63*distance-hue)
      const light=shade(t)*(.96+.065*sin(distance*45+hue)+.038*sin(distance*122+hue))
      const k=p.length/3
      for(let j=0;j<=sides;j++){
        const angle=TAU*j/sides
        q.copy(centre).addScaledVector(a,w*cos(angle)*variance).addScaledVector(b,h*sin(angle)*variance)
        p.push(q.x,q.y,q.z)
        const s=light*(.925+.075*sin(angle*2+hue))
        col.push(wood.r*s,wood.g*s,wood.b*s)
        uv.push(distance*4,v+j/sides*.41)
        if(i&&j){
          const u=k+j,l=u-sides-1
          ix.push(l-1,l,u-1,u-1,l,u)
        }
      }
    }
    // Close cut ends only. Continuous reeds join at the back of the basket.
    if(!loop)for(let j=1;j<sides-1;j++){
      const end=from+n*(sides+1)
      ix.push(from,from+j+1,from+j,end,end+j,end+j+1)
    }
  }
  const ribs=58,rows=22
  function wall(angle,t,offset){
    const flare=t*(1.34-.34*t),wave=.0017*sin(3*angle+.49)+.00085*sin(7*angle-.29)
    const x=baseX+(rimX-baseX)*flare+offset+wave
    const z=baseZ+(rimZ-baseZ)*flare+offset+wave
    return ellipse(angle,x,z,bottom+(lip-bottom)*t+wave*t+.00063*sin(5*angle+t*2.7))
  }
  for(let i=0;i<ribs;i++){
    const angle=i*TAU/ribs
    const dx=.0036+rnd()*.00079
    rod(t=>wall(angle+.014*sin(t*PI),t,-.00039*cos(PI*t*rows+PI*i)),
      ()=>V(cos(angle),0,sin(angle)),29,dx,.00315,willow(),t=>.47+.52*t)
  }
  // Alternate which side of each upright the strip passes. Each pair of
  // contrasting courses just below the rim forms a dark decorative stripe.
  for(let row=0;row<rows;row++){
    const t=(row+.52)/rows,stripe=row===2||row===3||row===rows-4||row===rows-5
    const wave=u=>cos(PI*(u*ribs+row)-.014*sin(t*PI)*ribs*.5)
    rod(u=>wall(TAU*u,t,.00482*wave(u)),()=>up,ribs*5,.00195,.00293,
      stripe?row%2?0x794221:0x985732:willow(),
      u=>(.52+.52*t)*(.93-.13*wave(u)*wave(u)),7,true)
  }
  // Woven base. The last rods disappear under the foot of the wall.
  const pitch=.0083,bar=V(0,0,1)
  for(let i=-23;i<=23;i++){
    const x=i*pitch,span=baseZ*sqrt(1-(x/baseX)**2)
    rod(t=>V(x,bottom-.001,(2*t-1)*span),()=>up,8,.0034,.00275,willow(),
      t=>.58-.18*(2*t-1)**2)
  }
  for(let i=-19;i<=19;i++){
    const z=i*.00635,span=baseX*sqrt(1-(z/baseZ)**2)
    const x=t=>(2*t-1)*span
    rod(t=>V(x(t),bottom-.001+.0038*cos(PI*(x(t)/pitch+i)),z),()=>up,ceilSteps(span),.00332,.0019,
      willow(),t=>.68-.24*((2*t-1)**2+(z/baseZ)**2))
  }
  function ceilSteps(radius){return Math.ceil(8*radius/pitch)}
  // Twisted herringbone rim, footer and two pieces of diagonal binding.
  function braid(t,turns,strands,offset,width){
    for(let i=0;i<strands;i++){
      const phase=u=>u*TAU*turns+i*TAU/strands
      rod(u=>{
        const pt=wall(u*TAU,t,offset*cos(phase(u)))
        pt.y+=offset*sin(phase(u))
        return pt
      },()=>up,turns*11,width,width*.94,[0xd39b59,0xb6753d,0xe3b174,0xb87b3e][i],
      u=>(.69+.38*t)*(.90+.14*sin(phase(u))),7,true)
    }
  }
  braid(1,37,3,.0045,.00419)
  braid(.94,30,2,.0027,.00294)
  braid(.018,24,2,.0038,.0038)
  // Carrying loop tilted back against the far edge. A stout inner cane and
  // slimmer spiral rods form the handle, with close-wrapped joints at its feet.
  const handle=t=>V(rimX*cos(PI*t),lip-.007+.123*sin(PI*t),-.152*sin(PI*t))
  const plane=V(0,.152,.123).normalize()
  rod(handle,()=>plane,100,.009,.009,0x85502e,()=>.93,10)
  function coil(start,span,turns,radius,width,offset,color){
    const path=t=>{
      const u=start+t*span,angle=t*turns*TAU+offset
      const tangent=V(-rimX*sin(PI*u),.123*cos(PI*u),-.152*cos(PI*u)).normalize()
      return handle(u).addScaledVector(plane,radius*cos(angle))
        .addScaledVector(tangent.cross(plane),radius*sin(angle))
    }
    rod(path,()=>plane,Math.ceil(turns*12),width,width,color,()=>1,7)
  }
  for(let i=0;i<5;i++)coil(0,1,12,.0087,.003,TAU*i/5,willow())
  for(const start of [.012,.902,.359,.593])coil(start,start<.1||start>.9?.086:.048,10,.012,.00185,0,0xae6d35)
  for(const sign of [-1,1]){
    for(let j=-3;j<=3;j++){
      const z=j*.0043
      rod(t=>V(sign*(.239+.014*cos(TAU*t)+.004*sin(TAU*t)),.121+.031*sin(TAU*t),z+.003*sin(TAU*t)),
        ()=>bar,30,.00224,.00226,j%2?0xb67c45:0xd9a568,()=>.86,7,true)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(col,3))
  g.setIndex(ix);g.computeVertexNormals();g.computeBoundingBox()
  return g
}

// Long irregular striations parallel to each cane. The same microrelief
// modulates pigment and specular highlights on a wet, polished strip.
export function willowSkin(){
  const rnd=random(83723),w=512,h=192,data=new Uint8Array(w*h*4)
  const grain=Array.from({length:h},()=>rnd()-.5)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const s=x/w*TAU,t=y/h*TAU
    const j=round(y+.94*sin(s+t*3)+.55*cos(4*s+t)+h)%h
    const scratch=sin(59*t+cos(3*s+t)*.93)
    const v=221+grain[j]*39+14*(rnd()-.5)+8*cos(18*t+sin(2*s+4*t))+7*scratch
    const i=4*(y*w+x)
    data[i]=clamp(v+4,0,255);data[i+1]=clamp(v,0,255);data[i+2]=clamp(v-9,0,255);data[i+3]=255
  }
  const map=new T.DataTexture(data,w,h)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.anisotropy=4;map.needsUpdate=true
  return map
}

// For each candidate orientation project the *actual* deformed cap and
// stipe, preserving the bottom and top of each occupied 5 mm cell. Measure
// against the woven floor, tapered wall and everything already in the basket.
// This runs once when opening. No rigid-body simulation in the render loop.
const grid=.005,stride=133,mid=66,centre=mid*(stride+1)
function projection(g,scale,rotation){
  const pos=g.attributes.position.array
  const transform=new T.Matrix4().makeRotationFromQuaternion(rotation).multiplyScalar(scale).elements
  const m=transform,base=g.boundingBox.getCenter(V())
  const low=new Float32Array(stride**2).fill(Infinity),high=new Float32Array(stride**2).fill(-Infinity)
  const cells=[]
  let y0=Infinity,y1=-Infinity
  for(let i=0;i<pos.length;i+=3){
    const x=pos[i]-base.x,y=pos[i+1]-base.y,z=pos[i+2]-base.z
    const ix=round((x*m[0]+y*m[4]+z*m[8])/grid)
    const iz=round((x*m[2]+y*m[6]+z*m[10])/grid)
    const h=x*m[1]+y*m[5]+z*m[9]
    const key=centre+ix+iz*stride
    if(low[key]===Infinity)cells.push(key)
    low[key]=min(low[key],h);high[key]=max(high[key],h)
    y0=min(y0,h);y1=max(y1,h)
  }
  // Approximate the centre of mass by the thickness of each column.
  // Horizontal coordinates stay in grid units, heights are in metres.
  let mass=0,cx=0,cz=0,cy=0
  for(const i of cells){
    const w=high[i]-low[i]+.002
    cx+=w*(i%stride-mid);cz+=w*(floor(i/stride)-mid)
    cy+=w*(high[i]+low[i])*.5;mass+=w
  }
  return {low,high,cells,base,y0,y1,cx:cx/mass,cz:cz/mass,cy:cy/mass}
}

// A low placement can still balance on one tip. Prefer a wide patch of
// support on both sides of the centre, e.g. the cap edge and the cut foot.
function supportCost({cells,low,cx,cz},soil,offset,lift){
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  let wx=0,wz=0,sum=0,contacts=0
  for(const i of cells){
    const gap=lift+low[i]-soil[i+offset]
    if(gap>.009)continue
    const x=i%stride-mid-cx,z=floor(i/stride)-mid-cz
    const w=(1-gap/.009)**2
    wx+=x*w;wz+=z*w;sum+=w
    if(gap<.0048){
      x0=min(x0,x);x1=max(x1,x);z0=min(z0,z);z1=max(z1,z)
      contacts++
    }
  }
  const overhang=hypot(max(0,x0,-x1),max(0,z0,-z1))
  return .0028*overhang+.0011*hypot(wx,wz)/sum+.018/sqrt(contacts)
}
export function arrangeFinds(finds){
  const pile=new T.Group()
  const floorHeight=.0188,settle=.0007
  const soil=new Float32Array(stride**2)
  for(let i=0;i<soil.length;i++){
    const x=(i%stride-mid)*grid,z=(floor(i/stride)-mid)*grid
    // Remaining room up the wall, with a small allowance for the weave.
    const base=hypot(x/(baseX-.006),z/(baseZ-.006)),rim=hypot(x/(rimX-.011),z/(rimZ-.010))
    soil[i]=rim>1?Infinity:floorHeight+.123*clamp((base-1)/max(.001,base-rim),0,1)
  }
  const last=finds.slice(-visibleCount)
  const fruit=last.map(f=>{
    const model=mushroom(f.id,f.variant,f.condition,true,f.taken)
    const g=model.children[0].geometry,size=g.boundingBox.getSize(V())
    return {f,model,g,size}
  })
  // Use one display scale for the entire harvest. A full basket or a very
  // broad parasol gets more headroom without changing relative proportions.
  const volume=fruit.reduce((total,{size,f})=>total+size.x*size.y*size.z*f.scale**3,0)
  if(!fruit.length)return pile
  const longest=max(...fruit.map(({size,f})=>max(size.x,size.y,size.z)*f.scale))
  const ratio=min(1,.234/longest,Math.cbrt(.0135/volume))
  for(let j=0;j<last.length;j++){
    const {f,model,g,size}=fruit[j],rnd=random(4553+49*j)
    const scale=f.scale*ratio
    // A tall slender stipe needs a greater tilt than a broad, low cap.
    const lean=Math.atan2(size.y*.68,max(size.x,size.z)*.415)
    let best=null,loss=Infinity
    for(let k=0;k<28;k++){
      const yaw=rnd()*TAU,spin=rnd()*TAU
      const tilt=clamp(lean-.16+.46*rnd(),.75,1.51)
      const rotation=new T.Quaternion().setFromEuler(new T.Euler(0,yaw,-tilt,'YXZ'))
        .multiply(new T.Quaternion().setFromAxisAngle(up,spin))
      const shape=projection(g,scale,rotation)
      const {cells,low,y0,y1,cx,cy,cz}=shape
      // Spread the harvest across the floor before starting a new layer.
      for(let t=0;t<100;t++){
        const d=sqrt((t+rnd())/100),a=2.399963*t+spin+j
        const x=round(cos(a)*d*39),z=round(sin(a)*d*24)
        const offset=x+z*stride
        const radius=hypot((x+cx)/39,(z+cz)/24)
        const penalty=cy+.12*y1+.018*abs(radius-.64)+.012*abs(tilt-lean)
        let lift=floorHeight-y0
        if(lift+penalty>=loss)continue
        for(const cell of cells){
          const index=cell+offset
          if(index<0||index>=soil.length){lift=Infinity;break}
          lift=max(lift,soil[index]-low[cell])
          if(lift+penalty>=loss)break
        }
        if(lift+penalty>=loss)continue
        const cost=lift+penalty+supportCost(shape,soil,offset,lift)
        if(cost<loss){
          loss=cost
          best={x,z,lift:lift-settle,shape,rotation}
        }
      }
    }
    if(!best){model.children[0].geometry.dispose();continue}
    const {x,z,lift,shape,rotation}=best
    for(const cell of shape.cells){
      const i=cell+x+stride*z,h=lift+shape.high[cell]
      soil[i]=max(soil[i],h)
      // Close subpixel gaps left between adjacent rings of a wide cap.
      for(const d of [1,-1,stride,-stride])soil[i+d]=max(soil[i+d],h-.0027)
    }
    model.scale.setScalar(scale)
    model.quaternion.copy(rotation)
    model.position.set(x*grid,lift,z*grid).sub(shape.base.clone().applyQuaternion(rotation).multiplyScalar(scale))
    model.userData.find=f.index
    pile.add(model)
  }
  return pile
}

// Only the frame and mushroom bounds are included when fitting the orbit.
// This keeps the carrying loop in view even in a narrow portrait dialog.
function framePoints(pile){
  const points=[]
  for(let i=0;i<64;i++){
    const t=i/64,angle=TAU*t
    points.push(ellipse(angle,rimX+.012,rimZ+.012,lip+.007))
    points.push(ellipse(angle,baseX+.004,baseZ+.004,.004))
    points.push(V((rimX+.012)*cos(t*PI),lip+.006+.123*sin(t*PI),-.157*sin(t*PI)))
  }
  for(const model of pile.children){
    model.updateMatrix()
    const attr=model.children[0].geometry.attributes.position
    for(let i=0;i<attr.count;i+=83)points.push(V().fromBufferAttribute(attr,i).applyMatrix4(model.matrix))
  }
  return points
}
// Bake short-range occlusion once. Each bit marks one mesh in a 5 mm
// voxel, so a curved cap never casts a contact shadow onto itself.
function shadeContacts(basket,pile){
  const meshes=[basket,...pile.children.map(o=>o.children[0])]
  const width=120,depth=88,layer=width*depth,field=new Uint16Array(layer*100)
  const point=V(),offsets=[],weights=[]
  for(let x=-5;x<=5;x++)for(let y=-5;y<=5;y++)for(let z=-5;z<=5;z++){
    const r=sqrt(x*x+y*y+z*z)
    if(r>5)continue
    offsets.push(x+z*width+y*layer);weights.push(Math.exp(-r*.64))
  }
  const locations=meshes.map((mesh,j)=>{
    mesh.updateWorldMatrix(true,false)
    const pos=mesh.geometry.attributes.position,keys=new Int32Array(pos.count)
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld)
      const key=round(point.x/grid)+width/2+(round(point.z/grid)+depth/2)*width+(round(point.y/grid)+6)*layer
      field[key]|=1<<j
      keys[i]=key
    }
    return keys
  })
  for(const [j,mesh] of meshes.entries()){
    const {position,color}=mesh.geometry.attributes,keys=locations[j],mask=~(1<<j)
    const cache=new Map()
    for(let i=0;i<keys.length;i++){
      const key=keys[i]
      let shade=cache.get(key)
      if(shade===undefined){
        let density=0
        if(j||position.getY(i)<.158){
          for(let t=0;t<offsets.length;t++)if(field[key+offsets[t]]&mask)density+=weights[t]
        }
        shade=.18+.82*Math.exp(-density*.096)
        if(!j)shade*=.68+.32*clamp(position.getY(i)/.136,0,1)
        cache.set(key,shade)
      }
      color.setXYZ(i,color.getX(i)*shade,color.getY(i)*shade,color.getZ(i)*shade)
    }
    color.needsUpdate=true
  }
}
let cachedWeave,willowColors
export function mountBasket(canvas,finds){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
  const scene=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,.05,4)
  scene.environmentIntensity=.29
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  const sun=new T.DirectionalLight(0xffebc8,2.52)
  sun.castShadow=true
  sun.position.set(-.42,1,.31)
  Object.assign(sun.shadow.camera,{left:-.31,right:.31,top:.31,bottom:-.31,near:.21,far:2.2})
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias=-.00009;sun.shadow.normalBias=.00045;sun.shadow.radius=2
  const fill=new T.DirectionalLight(0xfff8ea,.47)
  fill.position.set(.56,.46,.74)
  scene.add(sun,sun.target,fill,new T.HemisphereLight(0xe4efff,0xae744a,.74))
  const grain=willowSkin()
  const willow=new T.MeshStandardMaterial({map:grain,bumpMap:grain,bumpScale:.00115,
    roughness:.59,vertexColors:true,side:T.DoubleSide})
  cachedWeave??=weaveBasket()
  willowColors??=cachedWeave.attributes.color.array.slice()
  cachedWeave.attributes.color.array.set(willowColors)
  const basket=new T.Mesh(cachedWeave,willow)
  basket.castShadow=basket.receiveShadow=true
  const pile=arrangeFinds(finds)
  shadeContacts(basket,pile)
  // Back the base weave with a recessed dark disc to simulate its underside.
  const pad=new T.Mesh(new T.CircleGeometry(1,72).rotateX(-PI*.5),
    new T.MeshStandardMaterial({color:0x633717,roughness:1}))
  pad.scale.set(baseX,.98,baseZ);pad.position.y=.004
  pad.receiveShadow=true
  scene.add(basket,pile,pad)
  const points=framePoints(pile),probe=V()
  let disposed=false,frame=0,lastWidth=0,lastHeight=0
  let yaw=.085,pitch=.65,zoom=.95
  function draw(){
    frame=0
    if(disposed)return
    const width=canvas.clientWidth,height=canvas.clientHeight
    if(!width||!height)return
    if(width!==lastWidth||height!==lastHeight){
      lastWidth=width;lastHeight=height
      renderer.setPixelRatio(min(2,max(1.4,window.devicePixelRatio||1)))
      renderer.setSize(width,height,false)
    }
    const ratio=width/height
    eye.position.set(sin(pitch)*sin(yaw),cos(pitch),sin(pitch)*cos(yaw))
    eye.lookAt(0,0,0);eye.updateMatrixWorld()
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
    for(const point of points){
      probe.copy(point).applyMatrix4(eye.matrixWorldInverse)
      x0=min(x0,probe.x);x1=max(x1,probe.x)
      y0=min(y0,probe.y);y1=max(y1,probe.y)
    }
    const size=max(y1-y0,(x1-x0)/ratio)*.529/zoom
    const x=(x0+x1)*.5,y=(y0+y1)*.5
    eye.left=x-ratio*size;eye.right=x+ratio*size
    eye.top=y+size;eye.bottom=y-size;eye.updateProjectionMatrix()
    renderer.render(scene,eye)
  }
  function refresh(){
    if(!disposed&&!frame)frame=requestAnimationFrame(draw)
  }
  environment().then(map=>{
    if(!disposed&&map){scene.environment=map;refresh()}
  })
  const controller=new AbortController(),pointsDown=new Map()
  function on(event,fn){canvas.addEventListener(event,fn,{signal:controller.signal})}
  function move(dx,dy){
    yaw-=dx;pitch=clamp(pitch+dy,.085,.975)
    refresh()
  }
  function magnify(ratio){zoom=clamp(zoom*ratio,.7,1.65);refresh()}
  on('pointerdown',e=>{
    if(e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    pointsDown.set(e.pointerId,[e.clientX,e.clientY])
    canvas.style.cursor='grabbing'
  })
  on('pointermove',e=>{
    const point=pointsDown.get(e.pointerId)
    if(!point)return
    if(pointsDown.size===1){
      move((e.clientX-point[0])*.009,(point[1]-e.clientY)*.0057)
    }else{
      const other=[...pointsDown.values()].find(p=>p!==point)
      const dist=(x,y)=>max(3,hypot(x-other[0],y-other[1]))
      magnify(dist(e.clientX,e.clientY)/dist(point[0],point[1]))
    }
    point[0]=e.clientX;point[1]=e.clientY
  })
  for(const name of ['pointerup','pointercancel','lostpointercapture'])on(name,e=>{
    pointsDown.delete(e.pointerId)
    if(!pointsDown.size)canvas.style.cursor='grab'
  })
  function reset(){
    yaw=.085;pitch=.65;zoom=.95;refresh()
  }
  on('dblclick',reset)
  on('keydown',e=>{
    const d={ArrowLeft:[-.19,0],ArrowRight:[.19,0],ArrowDown:[0,.13],ArrowUp:[0,-.13]}[e.key]
    if(d)move(...d)
    else if(e.key==='+'||e.key==='=')magnify(1.12)
    else if(e.key==='-')magnify(1/1.12)
    else if(e.key==='Home'||e.key==='0')reset()
    else return
    e.preventDefault();e.stopPropagation()
  })
  canvas.tabIndex=0;canvas.style.cursor='grab';canvas.style.touchAction='none'
  if(!canvas.hasAttribute('aria-label'))canvas.setAttribute('aria-label','Proutěný košík. Otoč pohled tažením nebo šipkami, přibliž prsty nebo klávesou plus.')
  const observer=new ResizeObserver(refresh)
  observer.observe(canvas)
  draw()
  return ()=>{
    if(disposed)return
    disposed=true;cancelAnimationFrame(frame);controller.abort();observer.disconnect()
    scene.environment=null
    for(const model of pile.children)model.children[0].geometry.dispose()
    for(const m of [basket,pad]){m.geometry.dispose();m.material.dispose()}
    sun.shadow.dispose();grain.dispose()
    scene.clear();renderer.dispose();renderer.forceContextLoss()
  }
}
