import * as T from './vendor/three.module.min.js'

// Reuse the selection across small steps. A plane can move by at most the
// camera translation plus the angular displacement times the eye distance.
// The envelope is deliberately wider than the cache's invalidation limits.
export function plantView(){
  let current
  const origin=new T.Vector3(),rotation=new T.Quaternion(),projection=new T.Matrix4()
  return function select(camera){
    if(current&&origin.distanceToSquared(camera.position)<.09&&
      Math.abs(rotation.dot(camera.quaternion))>Math.cos(.045)&&projection.equals(camera.projectionMatrix))return current
    origin.copy(camera.position)
    rotation.copy(camera.quaternion)
    projection.copy(camera.projectionMatrix)
    const matrix=new T.Matrix4().multiplyMatrices(projection,camera.matrixWorldInverse)
    const {planes}=new T.Frustum().setFromProjectionMatrix(matrix)
    const {x,y,z}=origin
    return current=(a,b,c,r)=>{
      const reach=r+.31+.091*Math.sqrt((x-a)**2+(y-b)**2+(z-c)**2)
      // Side planes alone suffice. Leave the existing distance limits intact.
      for(let i=0;i<4;i++){
        const {normal:n,constant}=planes[i]
        if(n.x*a+n.y*b+n.z*c+constant < -reach)return false
      }
      return true
    }
  }
}

// A 16 m stand can straddle the camera while most of its shoots are outside
// the picture. Keep the original order, template, wind attributes and draw
// count. Only repack the instance buffer when a run actually enters or exits.
export function sprigVisibility(geometry){
  const {sprigRoot,position,node}=geometry.attributes
  const buffer=sprigRoot.data,source=buffer.array
  const {count,stride}=buffer
  let modelRadius=0
  for(let i=0;i<position.count;i++){
    const dx=node.getX(i)+position.getX(i)-.5
    modelRadius=Math.max(modelRadius,Math.hypot(dx,position.getY(i),position.getZ(i)))
  }
  // The axis and radial vectors form an orthonormal basis. Bound the bend
  // separately and leave space for the common trunk lean and tip flutter.
  const runs=[]
  for(let first=0;first<count;){
    const from=first*stride
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
    do{
      const k=first*stride
      const x=source[k]+source[k+4]*.5,y=source[k+1]+source[k+5]*.5,z=source[k+2]+source[k+6]*.5
      const r=modelRadius*Math.max(source[k+7],source[k+15])+Math.abs(source[k+8])+Math.abs(source[k+9])
      x0=Math.min(x0,x-r);y0=Math.min(y0,y-r);z0=Math.min(z0,z-r)
      x1=Math.max(x1,x+r);y1=Math.max(y1,y+r);z1=Math.max(z1,z+r)
      first++
    }while(first<count&&first*stride-from<12*stride&&
      Math.abs(source[first*stride]-source[from])+Math.abs(source[first*stride+2]-source[from+2])<2.8)
    const end=first*stride
    runs.push({from,end,x:(x0+x1)*.5,y:(y0+y1)*.5,z:(z0+z1)*.5,
      radius:.65+.5*Math.hypot(x1-x0,y1-y0,z1-z0),visible:true})
  }
  const detail=geometry.userData.sprigDetail
  const {near,middle,far,offset}=detail
  let last=null
  return function update(visible,distance=0){
    // The distant tuft has a different silhouette. In the 2 m transition
    // submit both index ranges in one draw and choose one per shoot.
    const d=visible?distance-offset:0,start=geometry.drawRange.start
    detail.blend=d>24&&d<26?(d-24)*.5:0
    if(d>=26)geometry.setDrawRange(near+middle,far)
    else if(detail.blend)geometry.setDrawRange(near,middle+far)
    else if(d>12||(start!==0&&d>10))geometry.setDrawRange(near,middle)
    else geometry.setDrawRange(0,near)
    if(visible===last)return
    last=visible
    let changed=false,length=0
    for(const run of runs){
      const on=!visible||visible(run.x,run.y,run.z,run.radius)
      if(run.visible!==on){changed=true;run.visible=on}
      if(on)length+=run.end-run.from
    }
    if(!changed)return
    geometry.instanceCount=length/stride
    if(!length||length===source.length&&buffer.array===source)return
    if(length===source.length)buffer.array=source
    else{
      if(buffer.array===source)buffer.array=new Float32Array(source.length)
      let dest=0
      for(const run of runs)if(run.visible){
        buffer.array.set(source.subarray(run.from,run.end),dest)
        dest+=run.end-run.from
      }
    }
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0,length)
    buffer.needsUpdate=true
  }
}
