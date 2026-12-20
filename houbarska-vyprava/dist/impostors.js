import * as T from './vendor/three.module.min.js'

// Perspective snapshots of complete 16 m stands. A turn in place never
// changes the projection. Translation, including changes in eye height,
// ages the individual views. Limit both the allocation and work per frame.
// RGBA8 + depth, at most 28 MiB on the GPU. Keep mobile on geometry.
const size=256,capacity=56,near=8,far=160
const everything=()=>true

function card(plane){
  const depth=new T.DepthTexture(size,size,T.UnsignedIntType)
  const target=new T.WebGLRenderTarget(size,size,{depthTexture:depth,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  const origin=new T.Vector3()
  const material=new T.ShaderMaterial({
    uniforms:{image:{value:target.texture},depth:{value:depth},origin:{value:origin},distanceToPlane:{value:0}},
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
      varying vec2 v;
      varying vec3 ray;
      void main(){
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

export function standImpostors(renderer,scene,groups){
  const plane=new T.PlaneGeometry(),camera=new T.PerspectiveCamera(60,1,near,far)
  const slots=[],stands=[]
  for(const meshes of groups.values()){
    const box=new T.Box3()
    for(const m of meshes)box.union(m.geometry.boundingBox)
    // Only the visibility flag belongs in userData. Keep the scene graph
    // and its shared geometries out of the mesh's serializable metadata.
    const view={active:false}
    const stand={box,meshes,view,slot:null,source:null,far:false}
    for(const m of meshes)m.userData.standView=view
    stands.push(stand)
  }
  let tick=0,next=null
  function allocate(stand){
    if(stand.slot)return stand.slot
    let slot
    if(slots.length<capacity){
      slot=card(plane)
      slots.push(slot)
      scene.add(slot.mesh)
    }else{
      for(const s of slots)if(s.last<tick&&(!slot||s.last<slot.last))slot=s
      if(!slot)return
      slot.owner.slot=null
    }
    stand.slot=slot
    slot.owner=stand
    return slot
  }
  return {
    select(eye,frustum,walking){
      tick++;next=null
      for(const s of slots)s.owner.view.active=s.mesh.visible=false
      if(!walking)return
      let priority=0
      for(const stand of stands){
        const {box,slot}=stand
        if(!frustum.intersectsBox(box))continue
        const d=box.distanceToPoint(eye.position)
        // Use the nearest edge and leave a margin when walking back.
        stand.far=d>=(stand.far?32:34)
        if(!stand.far||d>=80)continue
        const drift=slot?.ready?slot.origin.distanceTo(eye.position)/(.034*d):Infinity
        if(drift<2){
          slot.last=tick
          stand.view.active=slot.mesh.visible=true
        }
        // Until a slot is ready or after a teleport, draw the real stand.
        const score=drift>=2?4-d/80:drift
        if(score>Math.max(1,priority)){next=stand;priority=score}
      }
    },
    capture(eye){
      if(!next)return
      const slot=allocate(next)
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
        m.visible=false
      }
      const previous=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(slot.target)
        renderer.render(next.source,camera)
      }finally{renderer.setRenderTarget(previous)}
      next.view.active=slot.mesh.visible=slot.ready=true
      slot.last=tick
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
