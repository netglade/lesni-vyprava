// Complementary opaque samples keep the same depth and occlusion rules as
// the rest of the forest. Never change the height to hide a model.
export const lodCoverage=`
  uniform bool steady;
  float transitionCoverage(vec2 fade){
    // Tell the lens about pixels in the porous band, including the final
    // fade to the ground. Fully resident surfaces keep their usual detail.
    return steady?1.-.86*max(4.*fade.x*(1.-fade.x),fade.y):1.;
  }
`
export const screenRank=`
  float screenRank(){
    return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  }
`
export const lodMask=lodCoverage+screenRank+`
  float maskLOD(vec2 fade){
    float rank=screenRank();
    if((rank<fade.x)!=(LOW_DETAIL==1)||rank<fade.y)discard;
    return transitionCoverage(fade);
  }
`

export const leafMask=lodMask+`
  float maskLeaf(vec3 p,float split,float limit){
    float d=distance(p.xz,cameraPosition.xz);
    return maskLOD(vec2(smoothstep(split-1.,split+1.,d),smoothstep(.72*limit,limit,d)));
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
