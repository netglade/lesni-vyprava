import * as T from './vendor/three.module.min.js'

let source
export function handData(){
  return source??=new T.FileLoader().setResponseType('arraybuffer').loadAsync('./art/hands.bin')
    .catch(e=>{source=null;throw e})
}

const ramp=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)
export function readHands(buffer){
  let offset=0
  return [false,true].map(left=>{
    const [n,count]=new Uint32Array(buffer,offset,2);offset+=8
    const points=Float32Array.from(new Int16Array(buffer,offset,3*n),x=>x*.01);offset+=6*n
    const tone=Float32Array.from(new Uint8Array(buffer,offset,3*n),x=>x/171);offset+=3*n
    offset=(offset+3)&~3
    const index=new Uint16Array(buffer,offset,count);offset+=2*count
    const geo=new T.BufferGeometry()
    geo.setIndex(new T.BufferAttribute(index,1))
    geo.setAttribute('position',new T.BufferAttribute(points,3))
    geo.setAttribute('color',new T.BufferAttribute(tone,3))
    geo.computeVertexNormals()
    const targets=[]
    // Separate finger influence from the wrist. The rest of the arm stays at
    // true scale even on a very thin chanterelle or a thick mature bolete.
    function target(deform){
      const shape=points.slice()
      for(let i=0;i<shape.length;i+=3)deform(shape,i,points[i],points[i+1],points[i+2])
      targets.push(new T.BufferAttribute(shape,3))
    }
    if(left){
      for(const gap of [-14,34])target((v,i,x,y,z)=>{
        const thumb=ramp(1,19,z),weight=ramp(-66,-6,x)
        v[i+2]+=weight*gap*(2*thumb-1)
        v[i]-=Math.abs(gap)*weight*.17
        v[i+1]+=.14*gap*weight*(thumb-.37)
      })
      target((v,i,x,y,z)=>{
        const curl=(1-ramp(-42,-16,z))*ramp(-91,-38,x)
        v[i+1]+=curl*11;v[i]+=curl*5;v[i+2]-=curl*8
      })
    }else{
      target((v,i,x,y,z)=>{
        const grip=(1-ramp(1,22,y))*ramp(-15,14,z)
        v[i+2]+=grip*3.1;v[i+1]-=grip*4.6
        v[i]-=grip*2.7*(1-ramp(16,54,x))
      })
    }
    // Interpolate normals with the grip to keep leather highlights attached.
    geo.morphAttributes.position=targets
    geo.morphAttributes.normal=targets.map(attr=>{
      const g=new T.BufferGeometry()
      g.setIndex(geo.index);g.setAttribute('position',attr);g.computeVertexNormals()
      return g.attributes.normal
    })
    geo.computeBoundingSphere()
    return geo
  })
}

// Object-space leather grain avoids the pole and wrist seams of cylindrical UVs.
// The three normal perturbations are blended in the same rest-space frame.
export function hide(leather){
  const skin=leather.clone()
  skin.roughness=.69;skin.side=T.FrontSide
  skin.onBeforeCompile=shader=>{
    const varying='varying vec3 restPoint,restNormal;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      restPoint=position/129.;restNormal=normal;
    `)
    shader.fragmentShader=varying+'uniform mat3 normalMatrix;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 blend=pow(abs(normalize(restNormal)),vec3(3.));
        blend/=max(.001,blend.x+blend.y+blend.z);
        vec3 t=restPoint;
        vec4 leatherTex=blend.x*texture2D(map,t.zy)+blend.y*texture2D(map,t.xz)+blend.z*texture2D(map,t.xy);
        diffuseColor*=leatherTex;
      `).replace('#include <normal_fragment_maps>',`
        vec2 tx=texture2D(normalMap,t.zy).xy*2.-1.;
        vec2 ty=texture2D(normalMap,t.xz).xy*2.-1.;
        vec2 tz=texture2D(normalMap,t.xy).xy*2.-1.;
        vec3 grain=vec3(0.,tx.y,tx.x)*blend.x+vec3(ty.x,0.,ty.y)*blend.y+vec3(tz,0.)*blend.z;
        normal=normalize(normal+normalize(normalMatrix*(grain+vec3(.00001)))*min(.32,length(grain)*.56));
      `)
  }
  return skin
}
