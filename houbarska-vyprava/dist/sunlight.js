import {sprigVertex} from './conifers.js'
import {mobile} from './mobile.js'
import * as T from './vendor/three.module.min.js'

// One stationary orthographic light volume per forest. Lit pixels in the final
// fog pass consult the same depth as the ground, branches and rocks.
export const direction=new T.Vector3(.412,.303,-.86).normalize()
const near=1,far=185
// The bake tests one caster, the receiver reconstructs four at a time.
// Keep both on the same undulating cutoff as the sunlight grazes the path.
const ceiling=(x,z)=>`5.85+1.15*sin(.59*${x}+.32*${z})+1.2*sin(.21*${x}-.15*${z})`
export function sunlight(renderer,scene,uniforms){
  const n=mobile?1024:renderer.capabilities.maxTextureSize>=4096&&!matchMedia('(pointer:coarse)').matches?4096:2048
  const depth=new T.DepthTexture(n,n,T.UnsignedIntType)
  depth.minFilter=depth.magFilter=T.NearestFilter
  const target=new T.WebGLRenderTarget(n,n,{depthTexture:depth,generateMipmaps:false,format:T.RedFormat})
  const eye=new T.OrthographicCamera(-70,70,30,-30,near,far)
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
            if(!tall&&p.y>${ceiling('p.x','p.z')})discard;
            #ifdef CROWN
              if(texture2D(opacityMap,v).a<(tall?.45:.61))discard;
            #endif
            #ifdef SPRIG
              if(v.x>=0.&&texture2D(opacityMap,v).a<(tall?.41:.55))discard;
            #endif
            #ifdef NEEDLE
              if(texture2D(opacityMap,v).r<.51)discard;
            #endif
            // The red plane of the upper bake retains the silhouette at
            // several filter widths. A high needle or leaf transmits more
            // than a solid branch. Near casters are handled by depth.
            #ifdef SOLID
              float density=.86;
            #else
              float density=.62;
            #endif
            gl_FragColor=vec4(density*smoothstep(2.6,6.35,p.y),0.,0.,1.);
          }`})
      mats.set(original,mat)
    }
    o.material=mat;o.visible=true
  }
  renderer.setRenderTarget(target);renderer.clear()
  renderer.render(scene,eye)
  // The grazing light used for the path intentionally has a low ceiling.
  // Bake a second, complete volume so high branches can shade one another.
  // The depth shades foliage, the red channel filters light on the ground.
  // Both maps are static for the expedition.
  const side=n*3/4
  const upper=new T.DepthTexture(side,side,T.UnsignedIntType)
  upper.minFilter=upper.magFilter=T.NearestFilter
  const crown=new T.WebGLRenderTarget(side,side,{depthTexture:upper,generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter,format:T.RedFormat})
  uniforms.crownCover.value=crown.texture
  tall.value=true
  // Low plants cannot shade the canopy. Restore their original visibility
  // with the other casters after the second pass.
  for(const [o,original] of swaps)if(original.userData.groundCasterOnly)o.visible=false
  for(const mat of mats.values())mat.colorWrite=true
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
const float shadowSpan=${(far-near).toFixed(1)};
// Fade each shadow comparison individually before filtering the silhouette.
vec4 sunVisibility(vec4 z,float limit,vec3 p,float depth){
  vec4 lit=step(vec4(limit),z);
  if(all(greaterThanEqual(z,vec4(limit))))return lit;
  vec4 travel=shadowSpan*(depth-z);
  vec4 height=p.y+sunVector.y*travel;
  // Even the lowest point of the canopy cut starts fading at 3 m.
  if(all(lessThanEqual(height,vec4(3.))))return lit;
  // Reconstruct the four blockers from their depths at the same sun angle.
  // Fade them before the low light volume ends, keeping other casters sharp.
  vec4 x=p.x+sunVector.x*travel;
  vec4 w=p.z+sunVector.z*travel;
  vec4 ceiling=${ceiling('x','w')};
  return max(lit,smoothstep(ceiling-.50,ceiling-.02,height));
}
#if defined(GROUND) && !defined(MODEL_STUDIO)
// A compact filter with zero weight and slope at the edge of its support.
// The kernel follows the projected position continuously across texels.
vec4 shadowWeights(float f){
  vec4 d=vec4(-1.,0.,1.,2.)-f;
  vec4 w=1.-.25*d*d;
  return w*w/dot(w,w);
}
// Separate long shadows from contacts before filtering. This keeps small
// objects grounded even on the sunlit side of a shadow boundary.
vec4 longShadow(vec4 depths,vec4 lit,float depth){
  return (1.-lit)*smoothstep(vec4(.18),vec4(.8),shadowSpan*(depth-depths));
}
vec4 shadowRow(vec2 uv,float z,vec3 p,float depth){
  vec2 h=vec2(sunPixel,0.);
  vec4 row=vec4(textureLod(sunDepth,uv-h,0.).r,textureLod(sunDepth,uv,0.).r,
                textureLod(sunDepth,uv+h,0.).r,textureLod(sunDepth,uv+2.*h,0.).r);
  return longShadow(row,sunVisibility(row,z,p,depth),depth);
}
#endif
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
    vec4 depths=vec4(texture2D(sunDepth,uv0).r,texture2D(sunDepth,uv0+h.xy).r,
                     texture2D(sunDepth,uv0+h.yx).r,texture2D(sunDepth,uv0+h.xx).r);
    vec4 v=sunVisibility(depths,z,p,s.z);
    float base=mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
    #if defined(GROUND) && !defined(MODEL_STUDIO)
      float range=distance(p,cameraPosition);
      if(range<10.){
        // Reuse the central 2x2 comparisons and replace only their long shadows.
        vec4 middle=longShadow(depths,v,s.z);
        vec4 edges=vec4(textureLod(sunDepth,uv0-h.xy,0.).r,textureLod(sunDepth,uv0+2.*h.xy,0.).r,
                        textureLod(sunDepth,uv0-h.xy+h.yx,0.).r,textureLod(sunDepth,uv0+2.*h.xy+h.yx,0.).r);
        vec4 sides=longShadow(edges,sunVisibility(edges,z,p,s.z),s.z);
        vec4 top=shadowRow(uv0-h.yx,z,p,s.z);
        vec4 bottom=shadowRow(uv0+2.*h.yx,z,p,s.z);
        vec4 wx=shadowWeights(f.x),wy=shadowWeights(f.y);
        float filtered=dot(wx,wy.x*top+wy.y*vec4(sides.x,middle.xy,sides.y)
                            +wy.z*vec4(sides.z,middle.zw,sides.w)+wy.w*bottom);
        float centre=mix(mix(middle.x,middle.y,f.x),mix(middle.z,middle.w,f.x),f.y);
        return max(0.,base+(centre-filtered)*(1.-smoothstep(5.,10.,range)));
      }
    #endif
    return base;
  #endif
}
`
