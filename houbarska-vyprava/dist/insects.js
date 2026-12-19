import * as T from './vendor/three.module.min.js'
import {distance,terrainSurface} from './ecology.js'
import {forestLight} from './light.js'
import {insectModels,beeDuration} from './insect-models.js'

const settings={
  butterfly:{scale:.0012,alert:2.85,duration:7.9},
  beetle:{scale:.00115,alert:.96,duration:1.9},
  bee:{scale:.00113,alert:.78,duration:beeDuration},
  midges:{scale:.001,alert:.94,duration:3.2},
  nest:{scale:.00135}
}

export function insects(scene,world,uniforms,maps,sites){
  const models=insectModels(maps,world.seed,world.trees),terrain=terrainSurface()
  const actors=[],root=new T.Group()
  root.name='insects';scene.add(root)
  // Match the diffuse forest shade and moving gaps in the canopy without
  // adding these millimetre-scale meshes to the sun's depth pass.
  const seen=new Set()
  function illuminate(o){
   if(!o.isMesh||o.material.isMeshBasicMaterial)return
   const m=o.material
   o.raycast=()=>{}
   if(seen.has(m))return
   seen.add(m)
   const original=m.onBeforeCompile
   const k=m.customProgramCacheKey()
   m.customProgramCacheKey=()=>k+'/insects'
   m.onBeforeCompile=(sh,r)=>{
    original.call(m,sh,r)
    forestLight(sh,uniforms)
    sh.vertexShader='varying vec3 insectAt;\n'+sh.vertexShader.replace('#include <project_vertex>',`
    vec4 insectPoint=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     insectPoint=instanceMatrix*insectPoint;
    #endif
    insectAt=(modelMatrix*insectPoint).xyz;
    #include <project_vertex>`)
    sh.fragmentShader='varying vec3 insectAt;\n'+sh.fragmentShader.replace('#include <aomap_fragment>',`
     #include <aomap_fragment>
     float gap=sunAt(insectAt,vec3(0.,1.,0.));
     float loc=texture2D(shade,insectAt.xz/144.+.5).r;
     float fill=(.74+.26*loc)*(.77+.24*gap);
     reflectedLight.directDiffuse*=.21+.87*gap;
     reflectedLight.indirectDiffuse*=fill;
     reflectedLight.indirectSpecular*=.78*fill;
     reflectedLight.directSpecular*=.25+.75*gap;
     #if defined(WING_SCALES) || defined(BEETLE_SHELL)
       // Both highlights follow the moving canopy shadow and the viewer.
       // The scales scatter sunlight more broadly than the polished shell.
       vec3 sunDir=mat3(viewMatrix)*sunVector;
       vec3 halfRay=sunDir+normalize(vViewPosition);
       float align=saturate(dot(normal,halfRay)*inversesqrt(max(.00001,dot(halfRay,halfRay))));
       float lit=gap*smoothstep(.0,.32,dot(normal,sunDir));
       #ifdef WING_SCALES
         float sheen=.115*pow(align,12.)+.14*pow(align,51.);
         reflectedLight.directSpecular+=lit*sheen*mix(vec3(.64,.69,.79),diffuseColor.rgb,.32);
       #else
         float glint=.115*pow(align,16.)+.48*pow(align,76.);
         reflectedLight.indirectSpecular*=1.+1.15*gap;
         reflectedLight.directSpecular+=lit*glint*vec3(.96,.92,.82);
       #endif
     #endif
    `)
   }
  }

  // Sites of the same kind never overlap in viewing range. Reuse a single
  // articulated model; only mounds and their terrain-fitted runs are unique.
  function build(kind,locations){
    const place=new T.Group(),body=new T.Group(),config=settings[kind]
    const {scale}=config
    const state={player:null,distance:Infinity,walk:0,age:100,low:false}
    let current=null,cos=1,sin=0,elapsed=0,nextFlight=Infinity
    place.name=kind;place.visible=false;place.scale.setScalar(scale)
    root.add(place);place.add(body)
    function base(x,z){
      const X=place.position.x+scale*(cos*x+sin*z)
      const Z=place.position.z+scale*(cos*z-sin*x)
      return (terrain(X,Z)-place.position.y)/scale
    }
    function enter(site,player){
      current=site
      place.position.set(site.x,terrain(site.x,site.z),site.z)
      body.position.y=kind==='bee'?.439/scale:kind==='midges'?(1.05+.19*Math.sin(site.phase))/scale:0
      const angle=kind==='nest'?0:kind==='butterfly'?Math.atan2(site.x-player.x,site.z-player.z):site.phase
      place.rotation.y=angle;cos=Math.cos(angle);sin=Math.sin(angle)
      elapsed=state.walk=site.phase
      state.age=100;state.distance=Infinity
      nextFlight=elapsed+4+site.phase
    }
    if(kind==='nest')enter(locations[0])
    const animate=models[kind](body,base,scale,locations[0])
    actors.push((player,dt)=>{
      const site=locations.find(s=>distance(player,s)<s.range)
      place.visible=!!site
      if(!site){current=null;return}
      if(site!==current)enter(site,player)
      const d=distance(player,site)
      elapsed+=dt;state.age+=dt
      if(kind==='nest'){
        state.player=player;state.distance=d
        animate(elapsed,dt,state)
        return
      }
      const disturbed=state.distance>config.alert&&d<=config.alert
      const flying=kind==='butterfly'||kind==='bee'
      if(dt&&state.age>config.duration&&(disturbed||flying&&elapsed>=nextFlight)){
        state.age=0;state.low=player.knife
        nextFlight=elapsed+config.duration+7+site.phase*1.6
      }
      if(kind!=='beetle'||state.age>config.duration)state.walk+=dt
      state.player=player;state.distance=d
      animate(elapsed,state.age,state)
    })
  }
  for(const kind of Object.keys(settings)){
    const locations=sites.filter(s=>s.kind===kind)
    if(kind==='nest')for(const s of locations)build(kind,[s])
    else if(locations.length)build(kind,locations)
  }
  root.traverse(illuminate)
  let lastTime=null
  return {
    move(player,time,harvest=false){
      const dt=lastTime===null||player.photo||harvest?0:T.MathUtils.clamp(time-lastTime,0,.1)
      lastTime=time
      if(harvest)return
      for(const move of actors)move(player,dt)
    },
    dispose(){
      // The forest owns the scene's geometry, material and texture disposal.
      root.traverse(m=>{if(m.isInstancedMesh)m.dispose()})
    }
  }
}
