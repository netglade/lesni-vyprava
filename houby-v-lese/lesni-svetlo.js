import {lighting} from './light.js'
import {BufferAttribute} from './vendor/three.module.min.js'

// One set of materials per forest, shared by every live specimen and cut foot.
// Presets are uniform data so the exact same scene can be photographed repeatedly.
export function forestFinish(light,setting){
  const pool=new Map()
  function finish(source){
    if(pool.has(source))return pool.get(source)
    const m=source.clone()
    m.onBeforeCompile=shader=>{
      source.onBeforeCompile(shader)
      for(const name of ['sunMatrix','sunDepth','sunPixel','sunVector','shade','noiseMap'])shader.uniforms[name]=light[name]
      shader.uniforms.finishMode=setting
      const varying='varying vec3 surfacePoint; varying vec2 soilMask;\n'
      shader.vertexShader=varying+'attribute vec2 stump;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        surfacePoint=position;
        soilMask=stump;
      `)
      shader.fragmentShader=lighting+varying+`
        uniform vec3 finishMode;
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
          if(soilMask.x>0. && finishMode.y>0. && height<.073){
            vec3 seed=vec3(soilMask.y,soilMask.y*.496,soilMask.y*.311);
            float uneven=soilNoise(surfacePoint*97.+seed);
            float clumps=soilNoise(surfacePoint*389.+seed);
            float grain=soilNoise(surfacePoint*1290.+seed);
            float spill=uneven*.41+clumps*.34+grain*.25;
            float depth=max(0.,height-.008)/max(.001,soilMask.x);
            float damp=1.-smoothstep(.0,.54+uneven*.63,depth);
            float crust=smoothstep(.57,.72,spill+.19-.44*depth);
            float dots=smoothstep(.63,.78,.70*grain+.30*clumps);
            stain=finishMode.y*min(.94,damp*(.16+.30*spill+.55*crust+.69*dots));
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
          reflectedLight.directDiffuse*=mix(vec3(1.),tint*key,finishMode.x);
          reflectedLight.directSpecular*=mix(1.,key,finishMode.x);
          reflectedLight.indirectDiffuse*=mix(vec3(1.),tint*ambient,finishMode.x);
          reflectedLight.indirectSpecular*=mix(1.,ambient,finishMode.x);
          float localOcclusion=1.-finishMode.z*contact*(.52+.14*(1.-occ));
          reflectedLight.directDiffuse*=localOcclusion;
          reflectedLight.indirectDiffuse*=localOcclusion;
          reflectedLight.directSpecular*=localOcclusion*(1.-stain*.84);
          reflectedLight.indirectSpecular*=localOcclusion*(1.-stain*.84);
        `)
    }
    pool.set(source,m)
    return m
  }
  return (mesh,f)=>{
    const g=mesh.geometry, [start,end]=g.userData.stipe
    const a=new Float32Array(2*g.attributes.position.count)
    const seed=(f.variant%1731)*.1217
    const falloff=Math.min(.054,.012+.24*g.userData.stipeHeight)
    for(let i=start;i<end;i++){a[2*i]=falloff;a[2*i+1]=seed}
    g.setAttribute('stump',new BufferAttribute(a,2))
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(finish):finish(mesh.material)
  }
}
