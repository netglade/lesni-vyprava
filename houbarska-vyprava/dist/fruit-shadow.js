import * as T from './vendor/three.module.min.js'
import {direction} from './sunlight.js'

// Project the live cap and stipe onto a vertical plane perpendicular to
// the sun's horizontal bearing. A row stores the left and right contour.
// This includes the lean, the tilted rim and the individual stem taper.
const rows=48,horizontal=Math.hypot(direction.x,direction.z)
export function sunProfile(geometry,angle){
  const pos=geometry.attributes.position,end=geometry.userData.stipe[1]
  const c=Math.cos(angle),s=Math.sin(angle)
  const dx=(direction.x*c-direction.z*s)/horizontal,dz=(direction.x*s+direction.z*c)/horizontal
  const projected=i=>pos.getY(i)-(dx*pos.getX(i)+dz*pos.getZ(i))*direction.y/horizontal
  let height=0
  for(let i=0;i<end;i++)height=Math.max(height,projected(i))
  const bounds=new Float32Array(2*rows)
  for(let j=0;j<rows;j++){bounds[j*2]=Infinity;bounds[j*2+1]=-Infinity}
  for(let i=0;i<end;i++){
    const y=projected(i)
    if(y<0)continue
    const x=dz*pos.getX(i)-dx*pos.getZ(i)
    const j=2*Math.round((rows-1)*y/height)
    bounds[j]=Math.min(bounds[j],x)
    bounds[j+1]=Math.max(bounds[j+1],x)
  }
  // Some narrow stems have fewer rings than the vertical resolution.
  for(let i=0;i<rows;i++){
    if(Number.isFinite(bounds[2*i]))continue
    let j=i+1
    while(!Number.isFinite(bounds[2*j]))j++
    for(let k=0;k<2;k++){
      bounds[2*i+k]=i?T.MathUtils.lerp(bounds[2*i-2+k],bounds[2*j+k],1/(j-i+1)):bounds[2*j+k]
    }
  }
  return {bounds,height}
}

export function fruitShadows(count){
  const data=new Float32Array(2*rows*count)
  const map=new T.DataTexture(data,rows,count,T.RGFormat,T.FloatType)
  const params=Array.from({length:count},()=>new T.Vector4())
  const slots=[]
  return {
    uniforms:{fruitProfiles:{value:map},fruitShape:{value:params}},
    update(i,item,fade){
      const {root,model,angle,shadowScale}=item
      const strength=model?.visible?fade*T.MathUtils.smoothstep(shadowScale,.36,1):0
      if(!strength){params[i].w=0;return}
      const profile=item.profile??=sunProfile(model.children[0].geometry,angle)
      if(slots[i]!==profile){
        slots[i]=profile
        data.set(profile.bounds,i*2*rows)
        map.needsUpdate=true
      }
      params[i].set(root.position.y,root.scale.x,profile.height*root.scale.x,strength)
    },
    dispose(){map.dispose()}
  }
}

// Evaluate at the receiver's actual height, so a bank shortens the shadow
// and a downhill slope lengthens it. Only attenuate the direct sun term.
export const projectedFruit=`
  uniform sampler2D fruitProfiles;
  uniform vec4 fruitShape[ROOT_CONTACTS];
  uniform vec4 reach;
  float fruitSun(vec3 wp,float sun){
    if(sun<.24||distance(cameraPosition.xz,wp.xz)>6.5)return sun;
    vec2 axis=normalize(sunVector.xz);
    float slope=sunVector.y/length(sunVector.xz);
    float shadow=0.;
    for(int i=0;i<rootCount;i++){
      vec4 shape=fruitShape[i];
      if(shape.w==0.)continue;
      vec2 delta=wp.xz-roots[i].xy;
      float behind=-dot(axis,delta);
      float across=dot(delta,vec2(axis.y,-axis.x));
      if(behind<=0.||behind>1.6||abs(across)>.21*shape.y)continue;
      float y=wp.y-shape.x+behind*slope;
      float soft=.003+.019*behind;
      if(y<0.||y>shape.z+soft)continue;
      float row=min(1.,y/shape.z)*${rows-1}.;
      int j=min(int(row),${rows-2});
      vec2 a=texelFetch(fruitProfiles,ivec2(j,i),0).rg;
      vec2 b=texelFetch(fruitProfiles,ivec2(j+1,i),0).rg;
      vec2 span=mix(a,b,row-float(j))*shape.y;
      float edge=max(max(span.x-across,across-span.y),y-shape.z);
      float cover=(1.-smoothstep(-soft,soft,edge))*smoothstep(0.,.024,behind);
      shadow=max(shadow,cover*shape.w*(1.-smoothstep(1.05,1.6,behind)));
    }
    return sun*(1.-.77*shadow*smoothstep(.24,.57,sun)*(1.-reach.w));
  }
`
