import * as T from './vendor/three.module.min.js'

// RGB is stored in display space and alpha carries logarithmic camera depth.
// Two RGBA8 surfaces avoid a second scene render, extra depth textures or a
// dependency on floating point render targets. No camera jitter on the sight.
export const temporalFilter=`
  uniform sampler2D previousFrame;
  uniform mat4 toPrevious;
  uniform float persistence;
  float encodeDepth(float d){return .15*log2(1.+d);}
  vec4 resolveFrame(vec3 rgb,float dist,float mask,vec3 span){
    vec3 current=sRGBTransferOETF(vec4(rgb,1.)).rgb;
    vec4 result=vec4(current,encodeDepth(dist));
    if(mask*persistence<.01)return result;
    vec3 ray=vec3((v*2.-1.)*fov,-1.);
    vec4 clip=toPrevious*vec4(ray*dist,1.);
    if(clip.w<=0.||any(greaterThanEqual(abs(clip.xy),vec2(clip.w))))return result;
    vec2 uv=clip.xy*(.5/clip.w)+.5;
    vec4 past=texture2D(previousFrame,uv);
    // At a moving silhouette, bilinear filtering can span sky and several
    // branches. Allow a short tail there, reject newly revealed foreground.
    float error=abs(encodeDepth(clip.w)-past.a);
    float matchDepth=1.-smoothstep(.012,.065,error);
    float trust=mix(.39*smoothstep(2.,9.,dist),1.,matchDepth);
    float speed=length((uv-v)/pixel);
    trust*=1.-smoothstep(18.,80.,speed);
    // Bound the old colour by the current local contrast. A thin branch that
    // has blown into open sky must disappear as soon as its neighbours do.
    vec3 radius=.015+.58*span;
    vec3 old=clamp(past.rgb,current-radius,current+radius);
    result.rgb=mix(current,old,mask*persistence*trust);
    return result;
  }
`

export function motionFilter(uniforms){
  const surfaces=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false}))
  let valid=false,index=0
  const lastVP=new T.Matrix4(),position=new T.Vector3(),rotation=new T.Quaternion()
  uniforms.previousFrame={value:null}
  uniforms.toPrevious={value:new T.Matrix4()}
  uniforms.persistence={value:0}
  return {
    next(eye,size,dt,wind){
      const read=surfaces[index],write=surfaces[index^1]
      const continuous=valid&&dt>0&&dt<.16&&read.width===size.x&&read.height===size.y&&
        position.distanceToSquared(eye.position)<.36&&Math.abs(rotation.dot(eye.quaternion))>.988
      uniforms.persistence.value=continuous?Math.min(.73,Math.exp(-dt*12))*(1-.28*wind):0
      uniforms.toPrevious.value.multiplyMatrices(lastVP,eye.matrixWorld)
      uniforms.previousFrame.value=read.texture
      write.setSize(size.x,size.y)
      lastVP.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
      position.copy(eye.position);rotation.copy(eye.quaternion)
      valid=true;index^=1
      return write
    },
    reset(release=false){
      valid=false
      if(release)for(const surface of surfaces)surface.setSize(1,1)
    },
    dispose(){for(const surface of surfaces)surface.dispose()}
  }
}
