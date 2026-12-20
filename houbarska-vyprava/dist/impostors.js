import * as T from './vendor/three.module.min.js'
import {screenRank} from './vegetation-lod.js'

// Perspective snapshots of complete 16 m stands. A turn in place never
// changes the projection. Translation, including changes in eye height,
// ages the individual views. Limit both the allocation and work per frame.
// RGBA8 + depth, at most 28 MiB on the GPU. Keep mobile on geometry.
const size=256,capacity=56,near=8,far=160
const everything=()=>true
const steps=6

function card(plane){
  const depth=new T.DepthTexture(size,size,T.UnsignedIntType)
  const target=new T.WebGLRenderTarget(size,size,{depthTexture:depth,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  const origin=new T.Vector3()
  const material=new T.ShaderMaterial({
    uniforms:{image:{value:target.texture},depth:{value:depth},origin:{value:origin},distanceToPlane:{value:0},
      band:{value:new T.Vector2(0,1)}},
    vertexShader:`
      uniform vec3 origin;
      varying vec2 v;
      varying vec3 ray;
      void main(){
        v=uv;
        vec4 p=modelMatrix*vec4(position,1.);
        ray=p.xyz-origin;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D image,depth;
      uniform mat4 projectionMatrix;
      uniform vec3 origin;
      uniform float distanceToPlane;
      uniform vec2 band;
      ${screenRank}
      varying vec2 v;
      varying vec3 ray;
      void main(){
        float rank=screenRank();
        if(rank<band.x||rank>=band.y)discard;
        float z=texture2D(depth,v).r;
        if(z>=1.)discard;
        // Put each visible fragment back at its original depth. The clear
        // texels must not hide another crown, the sky or anything on the path.
        float d=${near*far}./(${far}.-z*${far-near}.);
        vec4 clip=projectionMatrix*viewMatrix*vec4(origin+ray*(d/distanceToPlane),1.);
        if(clip.z>clip.w)discard;
        gl_FragDepth=.5+.5*clip.z/clip.w;
        gl_FragColor=texture2D(image,v);
      }`
  })
  const mesh=new T.Mesh(plane,material)
  mesh.visible=false
  mesh.renderOrder=1
  return {mesh,target,origin,last:0,owner:null,ready:false}
}

// Project all corners, including the margin for moving foliage, onto
// a plane parallel to the capture sensor. An asymmetric frustum keeps the
// ground in the picture without wasting the bottom half on empty space.
function frame(camera,box,eye,slot){
  const {mesh,origin}=slot
  origin.copy(eye)
  camera.position.copy(eye)
  const centre=box.getCenter(mesh.position)
  camera.lookAt(centre)
  camera.updateMatrixWorld()
  const distance=Math.min(70,centre.distanceTo(eye))
  const p=new T.Vector3()
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity
  for(let i=0;i<8;i++){
    p.set((i&1?box.min:box.max).x,(i&2?box.min:box.max).y,(i&4?box.min:box.max).z)
    p.applyMatrix4(camera.matrixWorldInverse)
    const u=-p.x/p.z,v=-p.y/p.z
    l=Math.min(l,u);r=Math.max(r,u);b=Math.min(b,v);t=Math.max(t,v)
  }
  camera.projectionMatrix.makePerspective(l*near,r*near,t*near,b*near,near,far)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  mesh.quaternion.copy(camera.quaternion)
  mesh.position.set((l+r)*.5,(b+t)*.5,-1).multiplyScalar(distance)
    .applyMatrix4(camera.matrixWorld)
  mesh.scale.set((r-l)*distance,(t-b)*distance,1)
  mesh.material.uniforms.distanceToPlane.value=distance
}

// Each pixel belongs to exactly one of the new snapshot, the old snapshot
// and the live stand. Keep their usual opaque depth tests, even in a fade.
function show(slot,tick,lo,hi){
  slot.last=tick
  slot.mesh.visible=true
  slot.mesh.material.uniforms.band.value.set(lo,hi)
}

export function standImpostors(renderer,scene,groups){
  const plane=new T.PlaneGeometry(),camera=new T.PerspectiveCamera(60,1,near,far)
  const slots=[],stands=[]
  for(const meshes of groups.values()){
    const box=new T.Box3()
    for(const m of meshes)box.union(m.geometry.boundingBox)
    // Keep only the visibility controls in serializable mesh metadata.
    const view={active:false,fade:0}
    const stand={box,meshes,view,slot:null,source:null,far:false,seen:-1,level:0,old:null}
    for(const m of meshes){
      m.userData.standView=view
      if(m.material.isShaderMaterial)m.material.defines.STAND_FADE=1
    }
    stands.push(stand)
  }
  let tick=0,next=null
  function allocate(stand,refresh){
    if(stand.slot&&!refresh)return stand.slot
    let slot=slots.find(s=>!s.owner)
    if(!slot&&slots.length<capacity){
      slot=card(plane)
      slots.push(slot)
      scene.add(slot.mesh)
    }else if(!slot){
      for(const s of slots)if(s.last<tick&&(!slot||s.last<slot.last))slot=s
      if(!slot)return
      slot.owner.slot=null
    }
    if(refresh){
      stand.old=stand.slot
      stand.age=0
    }
    stand.slot=slot
    slot.owner=stand
    return slot
  }
  function display(stand){
    const {view,slot,old,level}=stand
    view.fade=level/steps
    view.active=level===steps
    if(old&&(!level||++stand.age>=steps)){
      old.owner=null
      stand.old=null
    }
    if(!level)return
    const cut=stand.old?view.fade*stand.age/steps:view.fade
    show(slot,tick,0,cut)
    if(stand.old)show(old,tick,cut,view.fade)
  }
  return {
    select(eye,frustum,walking){
      tick++;next=null
      for(const s of slots)s.mesh.visible=false
      let priority=0
      for(const stand of stands){
        const {box,slot}=stand
        if(!walking||!frustum.intersectsBox(box)){
          stand.level=0
          display(stand)
          continue
        }
        stand.continuous=stand.seen===tick-1
        stand.seen=tick
        const d=box.distanceToPoint(eye.position)
        // Use the nearest edge and leave a margin when walking back.
        stand.far=d>=(stand.far?32:34)
        const drift=slot?.ready?slot.origin.distanceTo(eye.position)/(.034*Math.max(1,d)):Infinity
        // A refresh waiting its turn must not flash the live model for
        // one frame. Retain the old view unless the eye really jumped.
        const usable=stand.far&&d<80&&drift<(stand.level?3:2)
        if(!stand.continuous||drift>=3||d>=80)stand.level=usable?steps:0
        else stand.level=T.MathUtils.clamp(stand.level+(usable?1:-1),0,steps)
        display(stand)
        if(!stand.far||d>=80||stand.old)continue
        // Until a slot is ready or after a teleport, draw the real stand.
        const score=drift>=2?4-d/80:drift
        if(score>Math.max(1,priority)){next=stand;priority=score}
      }
    },
    capture(eye){
      if(!next)return
      const refresh=next.level>0
      const slot=allocate(next,refresh)
      if(!slot)return
      const {meshes,box}=next
      if(!next.source){
        next.source=new T.Scene()
        for(const m of meshes){
          const copy=new T.Mesh(m.geometry,m.material)
          copy.matrixAutoUpdate=false
          next.source.add(copy)
        }
      }
      slot.ready=false
      frame(camera,box,eye.position,slot)
      for(let i=0;i<meshes.length;i++){
        const m=meshes[i],d=m.geometry.boundingBox.distanceToPoint(eye.position)
        // The live camera may have culled part of the stand. A later turn
        // can reveal it without moving the observer.
        m.userData.selectSprigs?.(everything,d)
        next.source.children[i].visible=d<80
      }
      const previous=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(slot.target)
        renderer.render(next.source,camera)
      }finally{renderer.setRenderTarget(previous)}
      slot.ready=true
      if(!refresh)next.level=next.continuous?1:steps
      display(next)
      if(next.view.active)for(const m of meshes)m.visible=false
    },
    dispose(){
      for(const {mesh,target} of slots){
        scene.remove(mesh)
        mesh.material.dispose()
        target.dispose()
      }
      plane.dispose()
    }
  }
}
