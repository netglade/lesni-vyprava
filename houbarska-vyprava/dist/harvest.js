import {readHands,hide} from './glove.js'
import * as T from './vendor/three.module.min.js'
import {sever} from './mushrooms.js'
import {resolution} from './soil-sampling.js'
import {clearLine} from './walk.js'
import {random,terrainSurface} from './ecology.js'
import {direction} from './sunlight.js'
import {forestLight} from './light.js'
const V=(x,y,z)=>new T.Vector3(x,y,z),{PI,sin,cos}=Math
const TAU=2*PI
const ease=(t,a,b)=>{t=Math.min(1,Math.max(0,(t-a)/(b-a)));return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t
const normal=v=>v.normalize()
const make=(parent,geometry,mat)=>{
  const mesh=new T.Mesh(geometry,mat)
  mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh)
  return mesh
}
function group(parent){const g=new T.Group();parent?.add(g);return g}
function metal(hex,r=.35){
  return new T.MeshStandardMaterial({color:hex,metalness:.71,roughness:r,side:T.DoubleSide})
}
function fabric(type,seed=129){
  const c=document.createElement('canvas'),s=512
  c.width=c.height=s
  const p=c.getContext('2d'),img=p.createImageData(s,s),d=img.data,r=random(seed)
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    let w
    if(type==='wood'){
      const line=y+(seed===129?0:seed%361)+18*sin(x*.0123+y*.023)+6*sin(x*.026-y*.047)+3*cos(x*.02)
      w=.86+sin(line*.8)*.055+sin(line*1.77)*.062+cos(line*.29)*.09+r()*.12
    }else w=.77+.14*sin(x*1.57)+.08*cos(y*1.57+(x%8<4?0:PI))+.21*r()+.04*sin((y+x)*.43)
    const n=(x+y*s)*4
    d[n]=d[n+1]=d[n+2]=Math.min(255,w*255);d[n+3]=255
  }
  p.putImageData(img,0,0)
  const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping
  return tex
}
function edgeHeight(t){return -10.3+18*t*(1-t)-5*t**5}
export function knife(arm,seed=129){
  const satin=metal(0xe4e6d9,.235),edge=metal(0xffffff,.136),bronze=metal(0xf7b65a,.28),dark=metal(0x575447,.44)
  const walnut=fabric('wood',seed)
  const wood=new T.MeshStandardMaterial({color:0xab5724,map:walnut,bumpMap:walnut,bumpScale:.0018,roughness:.43})
  const handle=group(arm)
  // Loft the polished curved blade from spine to honed bevel. Local units are mm.
  const positions=[],indices=[],uv=[]
  const n=42
  for(let i=0;i<=n;i++){
    const t=i/n,x=-t*91
    const spine=10.4-2.6*t-23*t**3,heel=edgeHeight(t)
    for(const [f,z] of [[0,1.52],[.74,1.13],[1,0],[.74,-1.13],[0,-1.52],[0,1.52]]){
      positions.push(x,mix(spine,heel,f),z*(1-.45*t*t))
      uv.push(t,f)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  for(let i=0;i<5;i++){
    const st=indices.length
    for(let j=0;j<n;j++){
      const a=j*6+i
      indices.push(a,a+6,a+1,a+1,a+6,a+7)
    }
    geo.addGroup(st,indices.length-st,i===1||i===2?1:0)
  }
  geo.setIndex(indices);geo.computeVertexNormals()
  make(handle,geo,[satin,edge])
  const sections=[[-2,10.7,7],[0,11.6,8.5],[13,11.8,9],[18,10,8.5],[31,10,9],[56,12,10],[82,14,10],[107,12,9],[112,10,7],[115,5,4],[116,1,1]]
  const handlePart=(slices,mat)=>{
    const g=new T.BufferGeometry(),pts=[],idx=[],uv=[]
    for(let i=0;i<slices.length;i++){
      const [x,y,z]=slices[i]
      for(let j=0;j<=32;j++){
        const a=j*TAU/32;pts.push(x,cos(a)*y-Math.max(0,x-40)**2*.0018,sin(a)*z)
        uv.push(x/116,j/32)
        if(i&&j){const q=i*33+j;idx.push(q-34,q-33,q,q-34,q,q-1)}
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx);g.computeVertexNormals();mat.side=T.DoubleSide;make(handle,g,mat)
  }
  handlePart(sections,wood);handlePart([[-3,10.9,8.5],[-2,11.67,9],[1,12.05,9.2],[11,12.2,9.5],[13,11.97,9.45],[14,11.4,9]],bronze)
  for(const a of [1,9,13])handlePart([[a,12.38,9.78],[a+.72,12.4,9.81]],dark)
  for(const x of [6,21,99]){
    const riv=make(handle,new T.CylinderGeometry(x===6?3.5:2.1,x===6?3.5:2.1,21,20),x===6?satin:bronze)
    riv.rotation.x=PI/2;riv.position.set(x,x>80?-6:1,0)
  }
  // Fine ridges along the back of a curved mushroom knife.
  for(let i=0;i<15;i++){
    const t=.1+.019*i
    const notch=make(handle,new T.BoxGeometry(.78,1.2,3.12),dark)
    notch.position.set(-91*t,10.3-2.6*t-23*t**3,0)
  }
  return handle
}

// Smooth curved rings with variable elliptical sections for a bent, stitched glove.
// Parallel transport avoids the twisting artifacts of a Frenet frame at each joint.
function loft(parent,points,material,{axis=V(0,0,1),wrinkles=.025,steps=34,sides=24,repeat=1,seam=false}={}){
  const center=new T.CatmullRomCurve3(points.map(([x,y,z])=>V(x,y,z)))
  const radii=new T.CatmullRomCurve3(points.map((p,i)=>V(i,p[3],p[4]??p[3])))
  const geo=new T.BufferGeometry(),p=[],uv=[],ix=[],tint=[],line=[]
  let right=axis.clone()
  for(let i=0;i<=steps;i++){
    const t=i/steps,u=center.getPoint(t),r=radii.getPoint(t),d=center.getTangent(t)
    right.addScaledVector(d,-right.dot(d)).normalize()
    const up=normal(new T.Vector3().crossVectors(d,right))
    for(let j=0;j<=sides;j++){
      const a=TAU*j/sides
      const crease=sin(t*57+sin(a*2.0)*2.1)+.67*sin(t*34+cos(a*3.0)*.9)+.36*sin(t*89+a*4.)
      const skew=1+wrinkles*crease
      const v=u.clone().addScaledVector(right,cos(a)*r.y*skew).addScaledVector(up,sin(a)*r.z*skew)
      if(j===0)line.push(v)
      p.push(v.x,v.y,v.z);uv.push(t*repeat,j/sides)
      const occlusion=.81+.095*crease+.085*sin(a+.27)
      tint.push(occlusion,occlusion,occlusion)
      if(i&&j){const k=i*(sides+1)+j;ix.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1)}
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  geo.setIndex(ix);geo.computeVertexNormals()
  make(parent,geo,material)
  if(seam){
    const seamGeom=new T.TubeGeometry(new T.CatmullRomCurve3(line),48,.39,6,false)
    make(parent,seamGeom,seam)
  }
}
function gloves(parent,left,m,geo){
  const {leather,cloth,thread,binding,skin}=m
  const arm=group(parent),sign=left?-1:1
  const glove=make(parent,geo,skin)
  arm.position.copy(left?V(-96,15,28):V(94,22,-15))
  const toArm=q=>q.map(([x,y,z,w,h])=>[x*sign,y,z,w,h])
  // A bound leather gauntlet, ribbed inner cuff and looser woven sleeve.
  const wrist=[[0,0,0,15,17],[9,1,6,20,23],[13,2,8,25,26],[19,4,13,26,27],[24,4,16,24,26],[34,6,23,25,27],[46,7,31,27,28],[59,10,39,28,30]]
  const sleeve=[[58,8,38,31,30],[64,9,42,38,37],[82,14,54,39,38],[93,13,64,41,37],[116,19,79,47,45],[142,26,108,46,43],[172,35,135,53,49],[201,52,162,55,49],[264,75,231,61,55],[470,151,430,68,64]]
  const axis=V(0,1,0)
  loft(arm,toArm(wrist),leather,{axis,wrinkles:.017,seam:thread,steps:48,sides:42})
  loft(arm,toArm(sleeve),cloth,{axis,steps:108,sides:44,wrinkles:.026,repeat:2})
  const strap=[[18,3,12,24,25],[20,3.3,13.4,28.2,29.3],[24,4,16,28.4,29.4],[32,5.3,21.3,28.4,29.4],[35,5.8,23.3,28.1,29],[37,6.1,24.6,25,26]]
  loft(arm,toArm(strap),m.strap,{axis,wrinkles:.004,steps:24,sides:42})
  const cuff=[]
  for(let i=0;i<35;i++){
    const u=i/34,f=1.38*sin(PI*u*14)
    cuff.push([41+28*u,7+2*u,27+19*u,26+7*u+f,26+7*u+f])
  }
  loft(arm,toArm(cuff),binding,{axis,wrinkles:.007,steps:68,sides:40})
  for(const [x,y,z,r] of [[38,6,25,26],[42,7,28,27],[59,8,39,35],[66,10,45,38]]){
    const edge=[[x-2,y,z-1,r-2],[x,y,z,r+1],[x+2,y,z+1,r]]
    loft(arm,toArm(edge),x<50?leather:binding,{axis,wrinkles:.008,sides:40,steps:6,seam:x===38?thread:null})
  }
  return {glove,arm}
}
function materials(gloves,normalMap){
  const clothMap=fabric('cloth')
  const leather=new T.MeshStandardMaterial({map:gloves,normalMap,normalScale:new T.Vector2(.47,.47),roughness:.56,vertexColors:true,side:T.DoubleSide})
  leather.color.setRGB(2.1,2.18,2.47)
  const cloth=new T.MeshStandardMaterial({map:clothMap,color:0x42573d,roughness:.93,bumpMap:clothMap,bumpScale:.0026,vertexColors:true,side:T.DoubleSide})
  const binding=cloth.clone();binding.color.setHex(0x364131)
  const thread=new T.MeshStandardMaterial({color:0x815e3d,roughness:.94})
  const strap=leather.clone();strap.color.setRGB(1.05,1.02,1.12)
  strap.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float row=abs(abs(vMapUv.x-.5)-.222);
      float stitch=(1.-smoothstep(.007,.032,row))*smoothstep(-.8,-.25,cos(vMapUv.y*303.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.193,.085),stitch*.69);
    `)
  }
  return {leather,cloth,binding,thread,strap,skin:hide(leather)}
}
export function equipment(scene,glove,normalMap,data,light){
  const root=group(scene),m=materials(glove,normalMap)
  const right=group(root),left=group(root)
  const [fist,open]=readHands(data)
  const palm=group(right);palm.position.x=11;palm.rotation.x=.24
  const {glove:hand,arm:sleeve}=gloves(palm,false,m,fist);knife(right)
  const {glove:other,arm:support}=gloves(left,true,m,open)
  if(light){
    // Keep leather grain, stitches and the contact shadow from the knife.
    // Only the direct sun is occluded by the overhanging branches.
    const surfaces=new Set()
    root.traverse(({material})=>{
      if(material)for(const m of [material].flat())surfaces.add(m)
    })
    for(const material of surfaces){
      const finish=material.onBeforeCompile,key=material.customProgramCacheKey()
      material.customProgramCacheKey=()=>key+'-forest'
      material.onBeforeCompile=(shader,renderer)=>{
        finish.call(material,shader,renderer)
        forestLight(shader,light)
        shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
          #include <aomap_fragment>
          vec3 handPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
          float gap=sunAt(handPoint,vec3(0.,1.,0.));
          reflectedLight.directDiffuse*=.23+.77*gap;
          reflectedLight.directSpecular*=.15+.85*gap;
        `)
      }
    }
  }
  right.scale.setScalar(.001);left.scale.setScalar(.001)
  root.visible=false
  return {root,right,left,hand,other,leftSleeve:support,rightSleeve:sleeve,
    contact(pad,joint){
      if(!left.visible){pad.set(0,-100,0);joint.copy(pad);return}
      const blend=other.morphTargetInfluences
      const gap=34*blend[1]-14*blend[0]
      pad.set(5-.17*Math.abs(gap),-4+.09*gap,25+gap).applyMatrix4(other.matrixWorld)
      joint.set(-26-.125*Math.abs(gap),6+.06*gap,36+.74*gap).applyMatrix4(other.matrixWorld)
    },
    rest(){sleeve.quaternion.identity();hand.morphTargetInfluences[0]=0},
    grip(gap,relax,squeeze,leftRise=0,rightRise=0){
      // Pronation rolls the hand around the wrist without raising the elbow.
      sleeve.quaternion.copy(right.quaternion).multiply(palm.quaternion).invert()
        .multiply(new T.Quaternion().setFromEuler(new T.Euler(-.18,-.21,.04+.045*squeeze+rightRise)))
      support.quaternion.copy(left.quaternion).invert()
        .multiply(new T.Quaternion().setFromEuler(new T.Euler(-.11,.36,.065-.16*relax-leftRise)))
      const offset=T.MathUtils.clamp(gap-15,-14,34)
      other.morphTargetInfluences[0]=Math.max(0,-offset/14)
      other.morphTargetInfluences[1]=Math.max(0,offset/34)
      other.morphTargetInfluences[2]=relax
      hand.morphTargetInfluences[0]=squeeze
    }
  }
}
function getLocalPosition(p,yaw,x,y,z){
  return V(p.x+cos(yaw)*x-sin(yaw)*z,p.y+y,p.z+sin(yaw)*x+cos(yaw)*z)
}
// Measure the actual stem in the frame of the reaching hand, including lean,
// age, ground scale and the random orientation of this particular mushroom.
export function gripPoint(model,scale,yaw){
  const g=model.children[0].geometry,[first,end]=g.userData.stipe
  const p=g.attributes.position
  const top=p.getY(first)*scale
  const h=Math.min(.085,top*.8,Math.max(g.userData.cut.height*scale+.016,top*.46))
  const a=model.rotation.y+yaw,c=cos(a),s=sin(a)
  let delta=Infinity,lo=Infinity,hi=-Infinity,x0=Infinity,x1=-Infinity
  for(let i=first;i<end;i++){
    const d=Math.abs(p.getY(i)*scale-h)
    if(d>delta+.0001)continue
    if(d<delta-.0001){lo=x0=Infinity;hi=x1=-Infinity;delta=d}
    const x=(c*p.getX(i)+s*p.getZ(i))*scale,z=(c*p.getZ(i)-s*p.getX(i))*scale
    lo=Math.min(lo,z);hi=Math.max(hi,z);x0=Math.min(x,x0);x1=Math.max(x,x1)
  }
  return {point:V((x0+x1)*.5,h,(lo+hi)*.5),radius:(hi-lo)*.5}
}
// The same knife pose is used by crouch-walking and at both ends of a pick.
// Lower it past the frame before switching to the reach in world space.
export function holdKnife(hand,aspect,time,drop=0){
  hand.position.set(Math.min(.233,.125*aspect)+.135*drop,-.113+.004*sin(time*1.92)-.32*drop,-.33+.055*drop)
  hand.rotation.set(-.42-.41*drop,-.65+.25*drop,-.48-.31*drop,'YXZ')
}
// Follow each glove to the middle of its independently raised sleeve.
// These points are in the same local millimetres as the lofts in gloves().
export function harvestContact(){
  const reach=new T.Vector4(0,0,0,0),left=V(0,-100,0),right=left.clone(),tip=left.clone()
  const leftArm=left.clone(),rightArm=left.clone()
  return {
    uniforms:{reach:{value:reach},pressLeft:{value:left},pressRight:{value:right},bladeTip:{value:tip},
      sleeveLeft:{value:leftArm},sleeveRight:{value:rightArm}},
    update(rig,amount){
      const {x,y,z}=rig.root.position
      reach.set(x,y,z,amount)
      if(rig.left.visible){
        left.set(-68,13,12).applyMatrix4(rig.left.matrixWorld)
        leftArm.set(-201,52,162).applyMatrix4(rig.leftSleeve.matrixWorld)
      }else{left.set(0,-100,0);leftArm.copy(left)}
      if(rig.right.visible){
        right.set(62,13,12).applyMatrix4(rig.right.matrixWorld)
        rightArm.set(201,52,162).applyMatrix4(rig.rightSleeve.matrixWorld)
        tip.set(-91,-15.3,0).applyMatrix4(rig.right.matrixWorld)
      }else{right.set(0,-100,0);rightArm.copy(right);tip.copy(right)}
    },
    clear(){
      reach.w=0
      left.set(0,-100,0);right.copy(left);tip.copy(left);leftArm.copy(left);rightArm.copy(left)
    }
  }
}

// Compare the two hand corridors in metres, relative to the planted stem.
// A lateral lean is only worthwhile if it saves more than a few cm of reach.
function approach(origin,player,dist,height,obstacles){
  const facing=Math.atan2(origin.x-player.x,player.z-origin.z)
  const ground=height(origin.x,origin.z)-origin.y
  function trial(offset){
    const yaw=facing+offset,c=cos(yaw),s=sin(yaw)
    const floor=(x,z)=>height(origin.x+c*x-s*z,origin.z+s*x+c*z)-origin.y
    function rise(side){
      let slope=0
      for(const d of [.14,.27,.46]){
        const y=Math.max(floor(side*d,.85*d),floor(side*d,.35*d-.075))
        slope=Math.max(slope,(y-ground-.01)/d)
      }
      return Math.atan(slope)
    }
    const left=rise(-1),right=rise(1)
    // The cutting hand needs more room than the hand on the stem.
    const score=Math.max(left,right)+.42*right+.08*Math.abs(offset)
    return {yaw,floor,left,right,score}
  }
  let best=trial(0)
  if(best.score>.2)for(const step of [-1,1,-2,2]){
    const next=trial(step*PI/15)
    if(next.score>=best.score-.015)continue
    const eye=getLocalPosition(origin,next.yaw,0,0,dist)
    if(clearLine(origin,eye,obstacles,.055)&&clearLine(player,eye,obstacles,.055))best=next
  }
  return best
}

// Low points of the moving glove, cuff and steel in each hand's local frame.
// Use the CPU surface shared with close shadows, including the fine soil mesh.
const cuttingHull=[
  [-91,-15.3,0],[-60,-3,-1.3],[-32,9,-1.5],[0,-10,-1.5],
  [25,-12,-27],[38,11,-31],[58,-3,-36],[77,19,-36],[102,20,-35],[113,-8,-28],
  [49,-37,1],[68,-30,-22],[86,-32,-14],[102,-29,-17]
]
const holdingHull=[[-35,-29,-46],[-62,-27,-49],[-71,-18,28],[-100,-7,24],[-14,-18,-39],[1,-14,31]]
function clearance(hand,points,floor,v){
  let lift=0
  for(const [x,y,z] of points){
    v.set(x,y,z).multiplyScalar(.001).applyQuaternion(hand.quaternion).add(hand.position)
    lift=Math.max(lift,floor(v.x,v.z)+.002-v.y)
  }
  return lift
}

export function picking(rig,item,find,player,height=terrainSurface(),obstacles=[]){
  const {root,right,left}=rig
  const {root:fruit,model}=item
  const origin=fruit.position.clone(),original=model.quaternion.clone()
  const size=model.children[0].geometry.boundingBox.getSize(new T.Vector3()).multiplyScalar(fruit.scale.x)
  const H=size.y,center=H*.415
  const initial=V(player.x,player.y,player.z),startLook=V(sin(player.yaw)*cos(player.pitch),sin(player.pitch),-cos(player.yaw)*cos(player.pitch)).add(initial)
  const focus=origin.clone().add(V(0,center,0))
  const dist=Math.max(.351,.392+(H-.12)*.77)
  const {yaw,floor,left:leftRise,right:rightRise}=approach(origin,player,dist,height,obstacles)
  const macro=getLocalPosition(origin,yaw,0,center+dist*.53,dist)
  const ground=floor(0,0),hill=floor(0,dist)
  macro.y=Math.max(macro.y+.82*Math.max(0,hill-ground),origin.y+hill+.15)
  const {point,radius}=gripPoint(model,fruit.scale.x,yaw)
  const section=model.children[0].geometry.userData.cut
  const blade=V(section.x,section.height,section.z).multiplyScalar(fruit.scale.x)
    .applyAxisAngle(V(0,1,0),model.rotation.y+yaw)
  const sweep=Math.max(.042,radius*1.22+.022)
  // Cut with the curved end of the edge. Pivot about that point instead of
  // the handle, so lifting the knuckles does not bury the tip in the slope.
  const across=Math.atan((floor(.13,0)-floor(-.03,0))/.16)
  const along=Math.atan((floor(0,.085)-floor(0,-.085))/.17)
  const tilt=T.MathUtils.clamp(across+Math.atan2(.038+ground-blade.y,.102),-.18,.94)
  const probe=V(),rotation=new T.Quaternion(),edge=V(),cutPose=new T.Quaternion()
  // Try the same edge with a higher wrist first. On very low stems use
  // a point closer to the tip so less steel projects beyond the cut.
  let best=Infinity
  for(const [ring,extra] of [[34,0],[34,.08],[37,.08],[39,.13]]){
    const u=ring/42
    right.quaternion.setFromEuler(new T.Euler(-PI/2-along,-.08,tilt+extra,'YZX'))
    right.position.set(.091*u,-.001*edgeHeight(u),0).applyQuaternion(right.quaternion).add(blade)
    const gap=clearance(right,cuttingHull,floor,probe)
    if(gap<best){
      best=gap
      edge.set(-.091*u,.001*edgeHeight(u),0)
      cutPose.copy(right.quaternion)
      if(!best)break
    }
  }
  const gripPose=new T.Quaternion().setFromEuler(new T.Euler(.08-along,.25,-.08-Math.max(leftRise,-across),'YZX'))
  function separate(){
    if(item.base)return
    item.cut()
    sever(model)
  }
  root.position.copy(origin);root.rotation.set(0,-yaw,0,'YXZ');root.visible=true
  const inverse=root.quaternion.clone().invert(),turn=new T.Quaternion(),pose=new T.Euler()
  const handPoint=V(0,0,0),carry=V(0,0,0),look=V(0,0,0)
  return {
    find,
    update(t,camera,time=0){
      const inOut=ease(t,0,.226)*(1-ease(t,.83,1))
      const advance=ease(t,.17,.429),cut=ease(t,.429,.612),retreat=ease(t,.612,.817)
      const reach=ease(t,.154,.384),pinch=ease(t,.32,.443)
      const lift=ease(t,.612,.765),away=ease(t,.733,.853)
      if(t>=.612)separate()
      const exit=1-ease(t,.78,1),settle=sin(PI*reach)
      camera.position.lerpVectors(initial,macro,inOut)
      camera.position.y+=.095*sin(inOut*PI)+.013*lift*exit
      camera.position.x-=cos(yaw)*.014*inOut*sin(t*PI)
      look.lerpVectors(startLook,focus,inOut)
      look.y+=.035*lift*(1-ease(t,.74,.925))
      camera.lookAt(look)
      camera.fov=mix(camera.aspect<1?74:67,camera.aspect<1?55:44,inOut);camera.updateProjectionMatrix()
      right.visible=t>.158&&t<.828
      left.visible=t>.144&&t<.86
      const stroke=advance*(1-retreat)
      const travel=sweep*(2*cut-1)
      right.rotation.set(-.42,-.19+.44*retreat,-.45+.57*retreat,'YXZ')
      right.quaternion.slerp(cutPose,stroke)
      right.position.copy(edge).applyQuaternion(right.quaternion).negate().add(blade)
      right.position.x+=.487*(1-advance)+.49*retreat
      right.position.y+=.166*(1-advance)+.096*retreat+stroke*travel*Math.tan(along)
      right.position.z+=.235*(1-advance)+advance*travel+.27*retreat
      right.position.y+=clearance(right,cuttingHull,floor,probe)
      carry.set(-.027*lift-.52*away,.078*lift+.079*away,.038*lift+.41*away)
      turn.setFromEuler(pose.set(-.13*lift,.24*lift,.14*lift-.19*away,'YXZ'))
      handPoint.copy(point).add(carry)
      left.position.copy(handPoint)
      left.position.x-=.51*(1-reach)+.004*(1-pinch)+.0055*reach
      left.position.y+=.124*(1-reach)+.014*settle+.002
      left.position.z+=.196*(1-reach)-.009*settle-.0015*reach
      rotation.setFromEuler(pose.set(-.18,.12,-.27-.65*leftRise)).slerp(gripPose,reach)
      left.quaternion.copy(turn).multiply(rotation)
      const adjust=clearance(left,holdingHull,floor,probe)
      left.position.y+=adjust
      // Once severed the mushroom must follow even a high retreat over a ridge.
      handPoint.y+=adjust*lift
      rig.grip?.(radius*1000-.7+(1-pinch)*18,1-ease(t,.235,.46),1-ease(t,.337,.49)+.71*retreat,leftRise,rightRise)
      if(player.knife&&(t<.14||t>.875)){
        rig.rest?.()
        right.visible=true
        holdKnife(right,camera.aspect,time,t<.14?ease(t,0,.135):1-ease(t,.88,1))
        right.position.applyQuaternion(camera.quaternion).add(camera.position).sub(origin).applyQuaternion(inverse)
        right.quaternion.premultiply(camera.quaternion).premultiply(inverse)
      }
      model.quaternion.copy(root.quaternion).multiply(turn).multiply(inverse).multiply(original)
      model.position.copy(point).applyQuaternion(turn).negate().add(handPoint).applyQuaternion(root.quaternion).divideScalar(fruit.scale.x)
      item.shadowScale=1-.68*ease(t,.612,.705)
      model.visible=t<.86
      return {focus:camera.position.distanceTo(look),amount:inOut*exit}
    },
    end(){
      root.visible=false;rig.rest?.();model.position.set(0,0,0);model.quaternion.copy(original)
      separate();item.shadowScale=.32;model.visible=false
    }
  }
}

// A small, terrain-conforming receiver underneath the hands keeps fine contact
// shadows independent of the broad, static canopy shadows.
export function closeShadows(scene,sun,renderer,height=terrainSurface()){
  // Use the terrain's own vertices and diagonal. An independently sampled
  // receiver can cut through the stem even with a small height offset.
  const cells=2*resolution,grid=new T.PlaneGeometry(2,2,cells,cells)
  const receiver=make(scene,grid,new T.ShadowMaterial({opacity:.55,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  receiver.visible=false;receiver.castShadow=false;receiver.renderOrder=1
  Object.assign(sun.shadow.camera,{left:-.57,right:.57,top:.57,bottom:-.57,near:.08,far:4.5})
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024)
  sun.shadow.bias=-.00009;sun.shadow.normalBias=.00082;sun.shadow.radius=2
  scene.add(sun.target)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  return {
    on(f){
      sun.shadow.intensity=0;receiver.material.opacity=0
      sun.castShadow=true
      sun.target.position.set(f.x,height(f.x,f.z),f.z)
      sun.position.copy(sun.target.position).addScaledVector(direction,2.5)
      receiver.visible=true
      const p=grid.attributes.position
      const x0=Math.round(f.x*resolution)-cells/2,z0=Math.round(f.z*resolution)-cells/2
      for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++){
        const x=(x0+i)/resolution,z=(z0+j)/resolution
        p.setXYZ(j*(cells+1)+i,x,height(x,z),z)
      }
      grid.computeVertexNormals()
      p.needsUpdate=true
      grid.computeBoundingSphere()
    },
    fade(a){sun.shadow.intensity=.84*a;receiver.material.opacity=.54*a},
    off(){receiver.visible=false;sun.castShadow=false;sun.position.copy(direction);sun.target.position.set(0,0,0)},
    dispose(){sun.shadow.dispose()}
  }
}
