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
      const varying='varying vec3 surfacePoint; varying vec2 soilMask;\n'
      shader.vertexShader=varying+'attribute vec2 stemSoil;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        surfacePoint=position;
        soilMask=stemSoil*vec2(.0001,.1217);
      `)
      shader.fragmentShader=varying+`
        float soilNoise(vec3 pos){
          vec2 xy=pos.xy+vec2(23.,73.)*floor(pos.z);
          return mix(noise2(xy),noise2(xy+vec2(23.,73.)),smoothstep(0.,1.,fract(pos.z)));
        }
        `+shader.fragmentShader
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
            vec3 humus=vec3(.115,.065,.028)*(.33+1.05*clumps+.52*grain);
            diffuseColor.rgb=mix(diffuseColor.rgb,humus,stain);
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
        `)
      forestLight(shader,light)
    }
    pool.set(source,m)
    return m
  }
  return {
    apply(mesh,f){
      const g=mesh.geometry, [start,end]=g.userData.stipe
      // Encode the height in tenths of a millimetre. Zero outside the stipe
      // keeps the flat cut faces clean, including when a saved find is reloaded.
      const a=new Uint16Array(2*g.attributes.position.count)
      const seed=f.variant%1731
      const falloff=Math.round(10000*Math.min(.062,.014+.28*g.userData.stipeHeight))
      for(let i=start;i<end;i++){a[2*i]=falloff;a[2*i+1]=seed}
      g.setAttribute('stemSoil',new BufferAttribute(a,2))
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(finish):finish(mesh.material)
    },
    dispose(){
      for(const m of pool.values())m.dispose()
      pool.clear()
    }
  }
}
