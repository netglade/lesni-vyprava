import {forestLight} from './light.js'
import {BufferAttribute} from './vendor/three.module.min.js'

// One set of materials per forest, shared by every live specimen and cut foot.
// Keep the atlas and basket independent of the forest's shadow textures.
export function forestFinish(light){
  const pool=new Map()
  function finish(source){
    if(pool.has(source))return pool.get(source)
    const m=source.clone()
    m.onBeforeCompile=shader=>{
      source.onBeforeCompile(shader)
      shader.uniforms.steady=light.steady??{value:false}
      const varying='varying vec3 surfacePoint; varying vec4 soilMask;\n'
      shader.vertexShader=varying+'attribute vec4 stemSoil;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        surfacePoint=position;
        soilMask=stemSoil*vec4(.0001,.1217,.001,.001);
        if(stemSoil.x==0.)soilMask.z*=.35+.65*smoothstep(-.05,.82,normal.y);
      `)
      shader.fragmentShader=varying+`
        uniform bool steady;
        float soilNoise(vec3 pos){
          vec2 xy=pos.xy+vec2(23.,73.)*floor(pos.z);
          return mix(noise2(xy),noise2(xy+vec2(23.,73.)),smoothstep(0.,1.,fract(pos.z)));
        }
        `+shader.fragmentShader
        // Reserve one alpha code in the opaque forest buffer. Even a single
        // pixel of a distant cap must use this frame's colour and detail.
        .replace('#include <opaque_fragment>',`#include <opaque_fragment>
          if(steady)gl_FragColor.a=254./255.;`)
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          // Local space keeps individual grains on the foot during picking.
          float height=surfacePoint.y;
          float stain=0.;
          if(soilMask.x>0. && height<.09){
            vec3 seed=vec3(soilMask.y,soilMask.y*.496,soilMask.y*.311);
            float uneven=soilNoise(surfacePoint*97.+seed);
            float clumps=soilNoise(surfacePoint*389.+seed);
            float grain=soilNoise(surfacePoint*1290.+seed);
            float spill=uneven*.41+clumps*.34+grain*.25;
            float depth=max(0.,height-.008)/max(.001,soilMask.x);
            float damp=1.-smoothstep(.0,.58+uneven*.66,depth);
            float crust=smoothstep(.54,.70,spill+.19-.41*depth);
            float dots=smoothstep(.60,.76,.70*grain+.30*clumps);
            stain=min(.96,damp*(.17+.31*spill+.65*crust+.83*dots));
            float dry=1.-smoothstep(.31,.66,soilMask.z);
            float moss=smoothstep(.22,.74,soilMask.w);
            vec3 pigment=mix(vec3(.20,.10,.032),vec3(.49,.27,.083),dry);
            pigment=mix(pigment,vec3(.102,.157,.029),moss);
            vec3 humus=pigment*(.52+.70*clumps+.54*grain);
            float grainMask=smoothstep(.39,.64,spill+.19*grain-.24*depth);
            stain=min(.95,stain*.56+.68*grainMask*(1.-smoothstep(.08,.72,depth)));
            diffuseColor.rgb=mix(diffuseColor.rgb,humus,stain);
          }
        `)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          // The film travels with the cap when it is lifted. Keep the
          // species pigment, the scales, the cut and the stipe untouched.
          float film=0.;
          float capWater=soilMask.x==0.?soilMask.z:0.;
          if(capWater>0.){
            vec2 p=surfacePoint.xz+surfacePoint.y*vec2(.31,-.23);
            // Use the existing roughness map for the fine breakup.
            float islands=.64*noise2(p*49.)+.36*(.38+1.6*(roughness-roughnessFactor));
            film=capWater*smoothstep(.32,.68,islands+.09*(capWater-.5));
            float satin=.17+.17*roughness;
            roughnessFactor=mix(roughnessFactor,min(roughnessFactor,satin),film);
          }
        `)
        .replace('#include <aomap_fragment>',`
          #include <aomap_fragment>
          // Use the terrain's baked sun volume, canopy gaps and ground occlusion.
          vec3 upright=vec3(0.,1.,0.);
          float skyGap=sunAt(tissuePosition,upright);
          float occ=texture2D(shade,tissuePosition.xz/144.+.5).r;
          float contact=1.-smoothstep(.007,.049,height);
          float ambient=(.60+.40*occ)*(.61+.19*skyGap);
          float key=.135+.57*skyGap;
          vec3 tint=mix(vec3(.96,.985,.965),vec3(1.,.98,.90),skyGap);
          float localOcclusion=1.-contact*(.52+.14*(1.-occ));
          float gloss=localOcclusion*(1.-stain*.84);
          vec3 bounce=mix(vec3(.94,1.,.89),vec3(.97,.99,1.),smoothstep(.0,.13,height));
          reflectedLight.directDiffuse*=tint*key*localOcclusion;
          reflectedLight.indirectDiffuse*=tint*bounce*ambient*localOcclusion;
          reflectedLight.directSpecular*=key*gloss*.72;
          reflectedLight.indirectSpecular*=ambient*gloss;
          if(film>0.){
            // In view space the second column is the world up direction.
            vec3 reflection=reflect(-geometryViewDir,normal);
            float sky=smoothstep(.03,.78,dot(reflection,viewMatrix[1].xyz));
            float edge=1.-clamp(dot(normal,geometryViewDir),0.,1.);
            reflectedLight.indirectSpecular+=vec3(.84,.92,1.)*ambient*film*sky*(.027+.068*edge*edge);
          }
        `)
      forestLight(shader,light)
    }
    pool.set(source,m)
    return m
  }
  return {
    apply(mesh,f,{wet=.5,moss=0}={}){
      const g=mesh.geometry, [start,end]=g.userData.stipe
      // Encode the height in tenths of a millimetre. Zero outside the stipe
      // keeps the flat cut faces clean, including when a saved find is reloaded.
      const a=new Uint16Array(4*g.attributes.position.count)
      const seed=f.variant%1731
      const falloff=Math.round(10000*Math.min(.062,.014+.28*g.userData.stipeHeight))
      const humidity=Math.round(wet*1000),cover=Math.round(moss*1000)
      for(let i=4*start;i<4*end;i+=4){
        a[i]=falloff;a[i+1]=seed;a[i+2]=humidity;a[i+3]=cover
      }
      // Reuse the moisture channel on the upper skin. Zero falloff keeps
      // soil off the cap, and all four channels stay zero on cut faces.
      if(g.userData.capVertices&&f.condition!=='mold'){
        const water=Math.max(0,Math.min(1,(wet+.075*moss-.32)/.51))
        const film=Math.round(1000*water*water*(3-2*water))
        if(film)for(let i=0;i<g.userData.capVertices;i++)a[4*i+2]=film
      }
      g.setAttribute('stemSoil',new BufferAttribute(a,4))
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(finish):finish(mesh.material)
    },
    dispose(){
      for(const m of pool.values())m.dispose()
      pool.clear()
    }
  }
}
