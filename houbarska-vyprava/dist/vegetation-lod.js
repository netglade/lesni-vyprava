// Complementary opaque samples keep the same depth and occlusion rules as
// the rest of the forest. Never change the height to hide a model.
export const lodMask=`
  void maskLOD(vec2 fade){
    float rank=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if((rank<fade.x)!=(LOW_DETAIL==1)||rank<fade.y)discard;
  }
`

export const leafMask=lodMask+`
  void maskLeaf(vec3 p,float split,float limit){
    float d=distance(p.xz,cameraPosition.xz);
    maskLOD(vec2(smoothstep(split-1.,split+1.,d),smoothstep(.72*limit,limit,d)));
  }
`

// A distant fallen leaf uses a subset of its original vertices. Both layers
// share one buffer, including any bends around a stem or along a slope.
export function leafIndices(geo,near,far){
  geo.setIndex(near.concat(far))
  geo.addGroup(0,near.length,0)
  if(far.length)geo.addGroup(near.length,far.length,1)
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
}

export function selectLeaves(geo,eye,split,limit){
  const box=geo.boundingBox
  const dx=Math.max(0,box.min.x-eye.x,eye.x-box.max.x)
  const dz=Math.max(0,box.min.z-eye.z,eye.z-box.max.z)
  const d2=dx*dx+dz*dz
  const near=geo.groups[0].count
  const first=d2>(split+1)**2?near:0
  geo.setDrawRange(first,geo.index.count-first)
  return d2<limit*limit&&first<geo.index.count
}
