import {sprigVertex} from './conifers.js'
import * as T from './vendor/three.module.min.js'

// One stationary orthographic light volume per forest. Lit pixels in the final
// fog pass consult the same depth as the ground, branches and rocks.
export const direction=new T.Vector3(.412,.303,-.86).normalize()
export function sunlight(renderer,scene,uniforms){
  const n=renderer.capabilities.maxTextureSize>=4096&&!matchMedia('(pointer:coarse)').matches?4096:2048
  const depth=new T.DepthTexture(n,n,T.UnsignedIntType)
  depth.minFilter=depth.magFilter=T.NearestFilter
  const target=new T.WebGLRenderTarget(n,n,{depthTexture:depth,generateMipmaps:false,format:T.RedFormat})
  const eye=new T.OrthographicCamera(-70,70,30,-30,1,185)
  const ctr=new T.Vector3(0,4.2,0)
  eye.position.copy(ctr).addScaledVector(direction,92)
  eye.lookAt(ctr);eye.updateMatrixWorld()
  uniforms.sunMatrix.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
  uniforms.sunDepth.value=depth;uniforms.sunPixel.value=1/n
  const swaps=[],mats=new Map(),skip=[],tall={value:false}
  for(const o of scene.children){
    const tag=o.material?.userData?.sunCaster
    if(!tag){skip.push([o,o.visible]);o.visible=false;continue}
    const original=o.material
    swaps.push([o,original,o.visible])
    let mat=mats.get(original)
    if(!mat){
      mat=new T.ShaderMaterial({side:T.DoubleSide,colorWrite:false,uniforms:{tall,opacityMap:{value:original.userData.shadowMask||null}},
        defines:{[tag]:1},
        vertexShader:`
          varying vec2 v; varying vec3 p;
          #ifdef SPRIG
            ${sprigVertex}
          #endif
          void main(){
            v=uv;
            vec4 w=vec4(position,1.);
            #ifdef USE_INSTANCING
              w=instanceMatrix*w;
            #endif
            #ifdef SPRIG
              w.xyz=sprigPosition(frame());
            #endif
            p=w.xyz;
            gl_Position=projectionMatrix*viewMatrix*w;
          }`,fragmentShader:`
          varying vec2 v; varying vec3 p; uniform sampler2D opacityMap; uniform bool tall;
          void main(){
            if(!tall&&p.y>5.85+1.15*sin(.59*p.x+.32*p.z)+1.2*sin(.21*p.x-.15*p.z))discard;
            #ifdef CROWN
              if(texture2D(opacityMap,v).a<(tall?.45:.61))discard;
            #endif
            #ifdef SPRIG
              if(v.x>=0.&&texture2D(opacityMap,v).a<(tall?.41:.55))discard;
            #endif
            #ifdef NEEDLE
              if(texture2D(opacityMap,v).r<.51)discard;
            #endif
            gl_FragColor=vec4(0.);
          }`})
      mats.set(original,mat)
    }
    o.material=mat;o.visible=true
  }
  renderer.setRenderTarget(target);renderer.clear()
  renderer.render(scene,eye)
  // The grazing light used for the path intentionally has a low ceiling.
  // Bake a second, complete volume so high branches can shade one another.
  // Only needles and leaves read it. Both maps are static for the expedition.
  const side=n===4096?3072:1536
  const upper=new T.DepthTexture(side,side,T.UnsignedIntType)
  upper.minFilter=upper.magFilter=T.NearestFilter
  const crown=new T.WebGLRenderTarget(side,side,{depthTexture:upper,generateMipmaps:false,format:T.RedFormat})
  tall.value=true
  ctr.y=10.4
  eye.position.copy(ctr).addScaledVector(direction,92)
  eye.top=38;eye.bottom=-38;eye.updateProjectionMatrix()
  eye.lookAt(ctr);eye.updateMatrixWorld()
  uniforms.crownMatrix.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
  uniforms.crownDepth.value=upper
  renderer.setRenderTarget(crown);renderer.clear()
  renderer.render(scene,eye);renderer.setRenderTarget(null)
  for(const [o,m,v] of swaps){o.material=m;o.visible=v}
  for(const [o,v] of skip)o.visible=v
  for(const mat of mats.values())mat.dispose()
  return {dispose(){target.dispose();crown.dispose()}}
}
export const contact=`
uniform mat4 sunMatrix;
uniform sampler2D sunDepth;
uniform float sunPixel;
uniform vec3 sunVector;
float sunlightAt(vec3 p,vec3 n){
  vec3 s=(sunMatrix*vec4(p+n*.013,1.)).xyz*.5+.5;
  float bias=.00016+.00032*(1.-abs(dot(n,sunVector)));
  vec2 texel=s.xy/sunPixel-.5;
  vec2 uv0=(floor(texel)+.5)*sunPixel;
  vec2 f=fract(texel);
  vec2 h=vec2(sunPixel,0.);
  float z=s.z-bias;
  #ifdef WOOD
    // A continuous quadratic kernel avoids the hard shadow stair-steps
    // that otherwise run across the collars and thin lower branches.
    vec2 k=floor(texel+.5),d=texel-k;
    vec2 l=.5*(.5-d)*(.5-d),r=.5*(.5+d)*(.5+d),m=.75-d*d;
    vec2 p0=(k+.5)*sunPixel;
    vec3 wx=vec3(l.x,m.x,r.x);
    vec3 row0=vec3(texture2D(sunDepth,p0-h.xx).r,texture2D(sunDepth,p0-h.yx).r,texture2D(sunDepth,p0+vec2(h.x,-h.x)).r);
    vec3 row1=vec3(texture2D(sunDepth,p0-h.xy).r,texture2D(sunDepth,p0).r,texture2D(sunDepth,p0+h.xy).r);
    vec3 row2=vec3(texture2D(sunDepth,p0+vec2(-h.x,h.x)).r,texture2D(sunDepth,p0+h.yx).r,texture2D(sunDepth,p0+h.xx).r);
    return dot(wx,l.y*step(vec3(z),row0)+m.y*step(vec3(z),row1)+r.y*step(vec3(z),row2));
  #else
  vec4 v=step(vec4(z),vec4(texture2D(sunDepth,uv0).r,texture2D(sunDepth,uv0+h.xy).r,texture2D(sunDepth,uv0+h.yx).r,texture2D(sunDepth,uv0+h.xx).r));
  return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
  #endif
}
`
