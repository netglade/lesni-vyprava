import * as T from './vendor/three.module.min.js'
import {distance,terrainSurface} from './ecology.js'
import {forestLight} from './light.js'
import {insectModels} from './insect-models.js'
import {insectVoice,swarmVoice} from './audio.js'

const settings={
  butterfly:{scale:.0012,alert:2.85,duration:7.9},
  beetle:{scale:.00138,alert:.67,duration:.8},
  bee:{scale:.00113},
  midges:{scale:.001,alert:1.12,duration:3.2},
  nest:{scale:.00135}
}

export function insects(scene,world,uniforms,maps,sites){
  const models=insectModels(maps,world.seed,world.trees),terrain=terrainSurface()
  const actors=[],voices=[],root=new T.Group()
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
     #ifdef MIDGE_WING
       float back=smoothstep(.42,.93,dot(normalize(insectAt-cameraPosition),sunVector));
       float flash=pow(abs(dot(normal,mat3(viewMatrix)*sunVector)),4.);
       totalEmissiveRadiance+=vec3(3.,2.625,1.9)*gap*back*flash;
     #endif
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
         float glint=.19*pow(align,16.)+1.12*pow(align,76.);
         reflectedLight.indirectSpecular*=1.+1.15*gap;
         reflectedLight.directSpecular+=lit*glint*vec3(.96,.92,.82);
       #endif
     #endif
    `)
   }
  }

  // Only foraging ranges and colonies can overlap. The other species
  // share one articulated model each across disjoint viewing ranges.
  function build(kind,locations){
    const place=new T.Group(),body=new T.Group(),config=settings[kind]
    const {scale}=config
    const state={player:null,distance:Infinity,walk:0,age:100,low:false,across:{x:1,z:0}}
    const voice=kind==='midges'?swarmVoice(config):kind==='bee'||kind==='beetle'?insectVoice(kind):null
    const point=new T.Vector3()
    if(voice)voices.push(voice)
    let current=null,cos=1,sin=0,elapsed=0,nextFlight=Infinity
    place.name=kind;place.visible=false;place.scale.setScalar(scale)
    root.add(place);place.add(body)
    function base(x,z){
      if(current.bark){
        const {bark,span}=current
        const u=T.MathUtils.clamp((1+x*scale/span)*.5,0,1)*(bark.length-1)
        const i=Math.min(Math.floor(u),bark.length-2)
        return (T.MathUtils.lerp(bark[i],bark[i+1],u-i)-place.position.y)/scale
      }
      const X=place.position.x+scale*(cos*x+sin*z)
      const Z=place.position.z+scale*(cos*z-sin*x)
      return (terrain(X,Z)-place.position.y)/scale
    }
    function enter(site,player){
      voice?.stop()
      state.site=current=site
      place.position.set(site.x,terrain(site.x,site.z),site.z)
      body.position.y=kind==='bee'?.439/scale:kind==='midges'?(1.05+.19*Math.sin(site.phase))/scale:0
      const angle=kind==='nest'||kind==='bee'?0:kind==='butterfly'?Math.atan2(site.x-player.x,site.z-player.z):site.angle??site.phase
      place.rotation.y=angle;cos=Math.cos(angle);sin=Math.sin(angle)
      elapsed=site.phase;state.walk=0
      state.age=100;state.distance=Infinity
      nextFlight=elapsed+4+site.phase
    }
    const fixed=kind==='nest'||kind==='bee'
    if(fixed)enter(locations[0])
    const animate=models[kind](body,base,scale,locations[0])
    actors.push((player,dt)=>{
      const site=locations.find(s=>distance(player,s)<s.range)
      place.visible=!!site
      if(!site){if(!fixed)current=null;voice?.stop();return}
      if(site!==current)enter(site,player)
      const d=distance(player,site)
      elapsed+=dt;state.age+=dt;state.player=player;state.dt=dt
      if(kind==='nest'){
        state.distance=d
        animate(elapsed,dt,state)
        return
      }
      if(kind==='bee'){
        const bee=animate(elapsed,state.age,state)
        voice.follow(player,bee.getWorldPosition(point),!player.photo&&state.air)
        return
      }
      const near=kind==='beetle'&&state.distance!==Infinity?distance(player,point):d
      const disturbed=state.distance>config.alert&&near<=config.alert
      if(dt&&state.age>config.duration&&(disturbed||kind==='butterfly'&&elapsed>=nextFlight)){
        state.age=0
        if(kind==='butterfly'){
          state.low=player.knife
          nextFlight=elapsed+config.duration+7+site.phase*1.6
        }else if(kind==='midges'){
          // Split across the approach, including a sidestep or walking backwards.
          const right=(d>.05?Math.atan2(site.x-player.x,player.z-site.z):player.yaw??0)+place.rotation.y
          state.across={x:Math.cos(right),z:Math.sin(right)}
        }
      }
      if(kind==='beetle'&&state.age>config.duration)state.walk+=dt
      state.distance=near
      const source=animate(elapsed,state.age,state)
      if(kind==='midges')voice.follow(player,site,state.age)
      if(kind==='beetle'){
        voice.follow(player,source.getWorldPosition(point),!player.photo&&!site.bark&&state.age>config.duration)
      }
    })
  }
  for(const kind of Object.keys(settings)){
    const locations=sites.filter(s=>s.kind===kind)
    if(kind==='nest'||kind==='bee')for(const s of locations)build(kind,[s])
    else if(locations.length)build(kind,locations)
  }
  root.traverse(illuminate)
  let lastTime=null
  return {
    root,
    move(player,time,harvest=false){
      const dt=lastTime===null||player.photo||harvest?0:T.MathUtils.clamp(time-lastTime,0,.1)
      lastTime=time
      if(harvest){for(const voice of voices)voice.stop();return}
      for(const move of actors)move(player,dt)
    },
    dispose(){
      for(const voice of voices)voice.stop()
      // The forest owns the scene's geometry, material and texture disposal.
      root.traverse(m=>{if(m.isInstancedMesh)m.dispose()})
    }
  }
}
