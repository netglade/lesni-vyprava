import {scenes,nextScene,titleAsset} from './title-scenes.js'
import {mobile,texturePath,setTitlePoster} from './mobile.js'
import {random} from './ecology.js'
import {leafAtlas} from './leaf-atlas.js'
import * as T from './vendor/three.module.min.js'

// The camera never moves. Retain the photographed ground at its full 4K
// resolution and draw only the nearby crowns, light and pollen over it.
function readCrowns(file){
  const n=new DataView(file).getUint32(0,true)
  const {eye,pitch,yaw,fov,layout}=JSON.parse(new TextDecoder().decode(new Uint8Array(file,4,n)))
  let offset=(n+7)&~3
  const camera=new T.PerspectiveCamera(fov,16/9,.028,96)
  camera.position.fromArray(eye)
  camera.rotation.set(pitch,-yaw,0,'YXZ')
  camera.updateMatrixWorld()
  const meshes=layout.map(({vertices,indices})=>{
    const g=new T.BufferGeometry()
    const buffer=new T.InterleavedBuffer(new Float32Array(file,offset,vertices*8),8)
    offset+=vertices*32
    for(const [key,count,i] of [['position',3,0],['uv',2,3],['tone',3,5]])
      g.setAttribute(key,new T.InterleavedBufferAttribute(buffer,count,i))
    const Index=vertices>65535?Uint32Array:Uint16Array
    g.setIndex(new T.BufferAttribute(new Index(file,offset,indices),1))
    offset+=indices*Index.BYTES_PER_ELEMENT
    return g
  })
  return {camera,meshes}
}

const wind=`
  uniform float seconds,windStrength;
  attribute vec3 tone;
  varying vec2 tex;
  varying vec3 pos,tint;
  varying float distanceZ;
  void main(){
    float t=seconds, wave=position.x*.71+position.z*.46;
    float gust=.18+windStrength*(1.14+.24*sin(t*.61-wave*.33));
    float sway=sin(1.34*t+wave)+.49*sin(2.07*t+wave*.85+position.y);
    float flutter=sin(3.83*t+position.y*4.4+position.z*2.7);
    float flex=.009+.092*smoothstep(.35,6.8,position.y);
    pos=position+flex*gust*vec3(sway+.19*flutter+.72*windStrength,.28*sway+.12*flutter,.49*sway+.34*windStrength);
    tex=uv;tint=tone;
    vec4 p=viewMatrix*vec4(pos,1.);
    distanceZ=-p.z;
    gl_Position=projectionMatrix*p;
  }`
const needles=`
  uniform sampler2D colour,depthMap;
  uniform vec2 size;
  uniform bool shadowPass;
  varying vec2 tex;
  varying vec3 pos,tint;
  varying float distanceZ;
  void main(){
    vec2 uv=gl_FragCoord.xy/size;
    if(distanceZ>texture2D(depthMap,uv).r*40.+.09)discard;
    vec4 leaf=texture2D(colour,tex);
    float mask=leaf.a;
    vec3 albedo=leaf.rgb*tint;
    if(mask<.29)discard;
    if(shadowPass){gl_FragColor=vec4(vec3(distanceZ/40.),1.);return;}
    vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
    if(n.y<0.)n=-n;
    vec3 sun=normalize(vec3(.412,.303,-.86));
    vec3 ray=normalize(pos-cameraPosition);
    float side=abs(dot(n,sun));
    float exposure=.5+.5*sin(2.35*pos.x+1.79*pos.z+pos.y*.95);
    float sky=smoothstep(.4,3.8,pos.y);
    vec3 ambient=mix(vec3(.39,.45,.47),vec3(.62,.67,.72),sky);
    float direct=.09+(.14+.24*sky)*smoothstep(.51,.91,exposure);
    vec3 rgb=.87*albedo*(ambient+vec3(1.34,1.13,.77)*direct*(.46+.63*side));
    float glare=pow(max(0.,dot(ray,sun)),12.);
    float air=1.-exp(-.00087*distanceZ*distanceZ);
    rgb=mix(rgb,mix(vec3(.27,.34,.36),vec3(.62,.57,.45),glare),air);
    rgb+=vec3(.15,.121,.064)*glare*smoothstep(3.,14.,distanceZ);
    #ifdef CLOSE_UP
      // The trees behind the mushroom are all beyond the sunlit bank.
      rgb=mix(rgb,vec3(.79,.76,.61),.56*smoothstep(3.,9.,distanceZ));
    #endif
    float coverage=smoothstep(.29,.50,mask);
    gl_FragColor=vec4(rgb*coverage,coverage);
  }`

const screen=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`
// Integrate visible gaps along each ray towards the projected sun. Nearby
// branches occlude the light more than distant crowns. The low resolution
// pass softens individual needle shadows without blurring the actual trees.
const scattering=`
  varying vec2 v;
  uniform sampler2D crowns,depthMap;
  uniform vec2 sun;
  uniform float strength;
  uniform float seconds;
  float clearance(vec2 q){
    float z=min(texture2D(crowns,q).r,texture2D(depthMap,q).r);
    return smoothstep(.081,.415,z);
  }
  void main(){
    vec2 delta=v-sun;
    float r=length(delta*vec2(1.778,1.));
    float density=0.;
    float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    for(int i=0;i<32;i++){
      float s=(float(i)+offset)/32.;
      vec2 p=sun+delta*(.08+s*.92);
      density+=clearance(p)*(1.26-.52*s);
    }
    density/=32.;
    float t=seconds;
    float gap=.66+.20*sin(.84*t+.4)+.11*sin(1.91*t)+.055*cos(3.05*t);
    float depth=clearance(v);
    vec2 d=delta*vec2(1.778,1.);
    vec2 dir=d/max(.001,r);
    float lobe=smoothstep(.67,.99,dot(dir,vec2(-.788,-.616)));
    float openSky=0.;
    for(int i=0;i<14;i++){
      float k=.024+.14*(float(i)+offset)/14.;
      openSky+=clearance(sun+dir*vec2(.5625,1.)*k);
    }
    openSky/=14.;
    float glow=exp(-r*6.6)*(.32+.45*gap)+.33*exp(-r*28.);
    float beam=(.1+.68*lobe)*(.10+.98*openSky)*(.42+.68*gap)*exp(-r*1.47);
    float veil=beam*(.28+.72*density)*(.36+.64*depth)+glow*(.24+.76*depth);
    gl_FragColor=vec4(veil*strength,density,depth,1.);
  }`
const sunlight=`
  varying vec2 v;
  uniform sampler2D haze;
  void main(){
    vec2 stepUV=vec2(1./768.,1./432.);
    vec3 light=texture2D(haze,v).rgb*.40;
    for(int i=0;i<6;i++){
      float a=float(i)*1.0472;
      light+=texture2D(haze,v+stepUV*vec2(cos(a),sin(a))*1.65).rgb*.10;
    }
    gl_FragColor=vec4(1.,.89,.645,light.r);
  }`

// A few grains become visible only while crossing a lit gap.
function pollen(uniforms,camera){
  const rnd=random(5347),points=[]
  // Scatter in the camera frustum, including for the low and upward shots.
  const scale=Math.tan(camera.fov*Math.PI/360)
  for(let i=0;i<82;i++){
    const d=1.2+12*rnd(),half=d*scale
    const p=new T.Vector3((rnd()*2-1)*half*camera.aspect,(rnd()*2-1)*half,-d)
    points.push(...p.applyMatrix4(camera.matrixWorld).toArray())
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float seconds;
      uniform vec2 size;
      varying float distanceZ;
      void main(){
        float phase=position.x*5.2+position.z;
        float t=seconds*(.31+.075*sin(phase));
        vec3 p=position+vec3(.39*sin(t+phase)+.073*cos(3.1*t),.21*cos(1.37*t+phase),.32*sin(t*.71));
        vec4 eye=viewMatrix*vec4(p,1.);
        distanceZ=-eye.z;
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(.013*size.y/max(.5,distanceZ),1.6,6.);
      }`,
    fragmentShader:`
      uniform sampler2D depthMap,haze;
      uniform vec2 size;
      varying float distanceZ;
      void main(){
        vec2 uv=gl_FragCoord.xy/size;
        if(distanceZ>40.*texture2D(depthMap,uv).r)discard;
        float dust=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));
        float light=smoothstep(.024,.23,texture2D(haze,uv).r);
        gl_FragColor=vec4(1.,.952,.786,dust*light*.71);
      }`
  })
  return new T.Points(geometry,material)
}

// Composite each 4K plate with its moving layer in the same context. The
// outgoing shot is opaque. Only the incoming shot needs a variable weight.
const composite=`
  varying vec2 v;
  uniform sampler2D plate,overlay;
  uniform vec2 crop,span;
  uniform float weight,defocus;
  void main(){
    vec2 uv=crop+v*span;
    vec4 front=texture2D(overlay,uv);
    if(defocus>0.){
      // The moving trees are beyond the focal plane of the mushroom.
      front*=.2;
      for(int i=0;i<8;i++){
        float a=float(i)*.785398;
        front+=.1*texture2D(overlay,uv+vec2(cos(a)*.5625,sin(a))*defocus);
      }
    }
    vec3 rgb=front.rgb+(1.-front.a)*texture2D(plate,uv).rgb;
    gl_FragColor=vec4(rgb,weight);
  }`

const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))

function createTitle(canvas){
  const files=new AbortController()
  const bitmapOptions={imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'}
  const images=new T.ImageBitmapLoader().setOptions(bitmapOptions)
  const textures=new Map(),views=new Map()
  let disposed=false,compiling
  async function geometry(id){
    // Inflate the lossless geometry while it downloads. Keep the original
    // file for older browsers and self-contained copies of the game.
    const path='./art/'+titleAsset(id,'koruny.bin')
    const {signal}=files
    if(globalThis.DecompressionStream&&location.protocol!=='file:'){
      try{
        const response=await fetch(T.DefaultLoadingManager.resolveURL(path+'.gz'),{signal})
        if(response.ok){
          const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
          return await new Response(stream).arrayBuffer()
        }
      }catch(error){if(signal.aborted)throw error}
    }
    const response=await fetch(T.DefaultLoadingManager.resolveURL(path),{signal})
    if(!response.ok)throw Error(path+' '+response.status)
    return response.arrayBuffer()
  }
  async function readTexture(name,path){
    const bitmap=path===texturePath('listovi.webp')
      ?await createImageBitmap(await leafAtlas(),bitmapOptions)
      :await images.loadAsync(path)
    const tex=new T.Texture(bitmap)
    tex.needsUpdate=true
    if(name.endsWith('hloubka.webp')){
      tex.generateMipmaps=false
      tex.minFilter=tex.magFilter=T.NearestFilter
    }
    return tex
  }
  function texture(name,compact){
    const path=texturePath(name,compact)
    if(!textures.has(path))textures.set(path,readTexture(name,path).catch(error=>{
      textures.delete(path)
      throw error
    }))
    return textures.get(path)
  }
  async function maps(id,compact){
    const [depthMap,plate,leaves]=await Promise.all([
      texture(titleAsset(id,'hloubka.webp'),compact),
      texture(titleAsset(id,'pruchod.jpg'),compact),
      texture('listovi.webp',compact)
    ])
    return {depthMap,plate,leaves}
  }
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'low-power',depth:false})
  renderer.autoClear=false
  renderer.sortObjects=false
  const screenCamera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const crowns=new T.WebGLRenderTarget(768,432)
  const haze=new T.WebGLRenderTarget(768,432,{depthBuffer:false})
  const overlay=new T.WebGLRenderTarget(1,1,{samples:4})
  const plane=new T.PlaneGeometry(2,2)
  const maxWidth=mobile?1536:matchMedia('(pointer:coarse)').matches?2048:3840
  function resize(){
    const ratio=Math.min(devicePixelRatio,3840/innerWidth,2160/innerHeight)
    const w=Math.ceil(innerWidth*ratio),h=Math.ceil(innerHeight*ratio)
    if(w!==canvas.width||h!==canvas.height)renderer.setSize(w,h,false)
    const width=Math.min(maxWidth,Math.ceil(Math.max(w,h*16/9)/16)*16)
    overlay.setSize(width,width*9/16)
  }
  function prepare(shot,{camera,meshes},{depthMap,plate,leaves}){
    const scene=new T.Scene()
    const uniforms={
      seconds:{value:0},windStrength:{value:0},colour:{value:leaves},depthMap:{value:depthMap},size:{value:new T.Vector2()},
      shadowPass:{value:false},sun:{value:new T.Vector2(...shot.sun)},strength:{value:shot.light},
      crowns:{value:crowns.texture},haze:{value:haze.texture},
      plate:{value:plate},overlay:{value:overlay.texture},weight:{value:1},
      crop:{value:new T.Vector2()},span:{value:new T.Vector2()},defocus:{value:shot.focus ? .004 : 0}
    }
    for(const g of meshes){
      const material=new T.ShaderMaterial({
        vertexShader:wind,fragmentShader:needles,side:T.DoubleSide,alphaToCoverage:true,
        defines:{CLOSE_UP:!!shot.focus},uniforms
      })
      // These batches were culled to this exact camera at export time.
      const mesh=new T.Mesh(g,material)
      mesh.frustumCulled=false
      scene.add(mesh)
    }
    const quad=(fragmentShader,transparent)=>new T.Mesh(plane,new T.ShaderMaterial({
      vertexShader:screen,fragmentShader,transparent,uniforms,depthWrite:false,depthTest:false
    }))
    const rays=quad(scattering,false),light=quad(sunlight,true),finish=quad(composite,true)
    const dust=pollen(uniforms,camera)
    function draw(seconds,weight,gust=0){
      uniforms.windStrength.value=gust
      uniforms.seconds.value=seconds
      uniforms.shadowPass.value=true
      uniforms.size.value.set(crowns.width,crowns.height)
      renderer.setRenderTarget(crowns)
      renderer.setClearColor(0xffffff,1);renderer.clear()
      renderer.render(scene,camera)
      renderer.setRenderTarget(haze)
      renderer.render(rays,screenCamera)
      renderer.setRenderTarget(overlay)
      renderer.setClearColor(0,0);renderer.clear()
      uniforms.size.value.set(overlay.width,overlay.height)
      uniforms.shadowPass.value=false
      renderer.render(scene,camera)
      renderer.render(light,screenCamera)
      renderer.render(dust,camera)
      renderer.setRenderTarget(null)
      // Match the cover crop of the initial poster, including portrait screens.
      const ratio=canvas.width/canvas.height*9/16
      const span=uniforms.span.value.set(Math.min(1,ratio),Math.min(1,1/ratio))
      uniforms.crop.value.set((1-span.x)*shot.crop/100,(1-span.y)*.5)
      uniforms.weight.value=weight
      renderer.render(finish,screenCamera)
    }
    async function warm(assets){
      // Compile against the same colour spaces used in draw(). Never write
      // the upcoming view to the visible canvas during the current shot.
      renderer.setRenderTarget(crowns)
      const programs=[scene,rays,light,dust].map(obj=>renderer.compileAsync(obj,camera))
      renderer.setRenderTarget(null)
      programs.push(renderer.compileAsync(finish,screenCamera))
      compiling=Promise.all(programs)
      await Promise.all([compiling,upload(assets)])
      if(disposed)return
      uniforms.shadowPass.value=true
      uniforms.size.value.set(crowns.width,crowns.height)
      renderer.setRenderTarget(crowns)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
    }
    function sharpen(maps){
      // Only the first desktop shot used these compact GPU textures.
      for(const key of ['depthMap','plate','colour'])uniforms[key].value.dispose()
      uniforms.depthMap.value=maps.depthMap
      uniforms.plate.value=maps.plate
      uniforms.colour.value=maps.leaves
    }
    return {draw,warm,sharpen,dispose(){
      scene.children.forEach(m=>{m.geometry.dispose();m.material.dispose()})
      for(const obj of [rays,light,finish,dust])obj.material.dispose()
      dust.geometry.dispose()
    }}
  }
  // Decode off the main thread and spread uploads over several frames.
  const uploaded=new WeakSet()
  let uploads=Promise.resolve()
  function upload(maps){
    // The desktop upgrade and the next shot can finish together.
    const task=uploads.then(async()=>{
      for(const tex of Object.values(maps)){
        if(disposed)return
        if(uploaded.has(tex))continue
        renderer.initTexture(tex)
        uploaded.add(tex)
        tex.image.close()
        await nextFrame()
      }
    })
    uploads=task.catch(()=>{})
    return task
  }
  async function load(id,opening=false){
    if(views.has(id))return views.get(id)
    const shot=scenes.find(s=>s.id===id)
    const [file,assets]=await Promise.all([
      geometry(id),maps(id,opening||mobile)
    ])
    if(disposed)return
    const view=prepare(shot,readCrowns(file),assets)
    try{await view.warm(assets)}
    catch(error){view.dispose();throw error}
    if(disposed){view.dispose();return}
    views.set(id,view)
    return view
  }
  async function sharpen(id){
    if(mobile)return
    const full=await maps(id,false)
    await upload(full)
    if(!disposed)views.get(id).sharpen(full)
  }
  async function dispose(){
    disposed=true
    files.abort()
    images.abort()
    for(const pending of textures.values())pending.then(tex=>{
      tex.dispose()
      tex.image.close()
    },()=>{})
    // Three polls the program handles until compileAsync settles.
    await compiling?.catch(()=>{})
    for(const view of views.values())view.dispose()
    for(const resource of [crowns,haze,overlay,plane,renderer])resource.dispose()
    renderer.forceContextLoss()
  }
  return {resize,load,sharpen,dispose}
}

const hold=12,fade=3
export function livingTitle(layer,load,store,onReady,create=createTitle){
  if(!layer)return {enter(){},frame(){},showPoster(){}}
  const poster=layer.parentElement.querySelector('#poster')
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  let state,canvas,live,current,incoming,next,failed=false,previous=0,elapsed=0,age=0
  function ready(){
    onReady?.()
    onReady=null
  }
  function select(selection){
    state=selection
    store('title',state)
    layer.dataset.scene=state.last
  }
  function showPoster(image=poster){
    setTitlePoster(image,state.last,path=>T.DefaultLoadingManager.resolveURL(path),failed)
  }
  function enter(selection=nextScene(load('title',state))){
    stop()
    failed=false
    select(selection)
    showPoster()
  }
  function start(){
    const surface=document.createElement('canvas')
    canvas=surface
    layer.append(surface)
    surface.addEventListener('webglcontextlost',fallback)
    live=create(surface)
    live.load(state.last,true).then(view=>{
      if(canvas===surface)current=view
    }).catch(error=>{if(canvas===surface)fallback(error)})
  }
  function queueNext(){
    const surface=canvas
    incoming=nextScene(state)
    live.load(incoming.last).then(view=>{
      if(canvas===surface)next=view
    }).catch(error=>{
      if(canvas!==surface)return
      // Keep playing the current shot. Retry only after another hold.
      console.warn('Další pohled do lesa se nepodařilo načíst.',error)
      incoming=null
      elapsed=0
    })
  }
  function stop(){
    layer.classList.remove('ready')
    canvas?.removeEventListener('webglcontextlost',fallback)
    canvas?.remove()
    live?.dispose()
    canvas=live=current=incoming=next=null
    previous=elapsed=age=0
  }
  function fallback(error){
    failed=true
    stop()
    showPoster()
    ready()
    console.warn('Úvodní obrazovka použije snímek lesa.',error)
  }
  function frame(now,visible,paused,gust){
    if(!visible||reduce.matches){
      if(visible&&reduce.matches)ready()
      if(canvas){
        stop()
        if(visible)showPoster()
      }
      return
    }
    if(paused||document.hidden||failed){previous=0;return}
    if(!canvas){
      try{start()}catch(error){fallback(error)}
    }
    if(!current||(previous&&now-previous<1000/30-1))return
    const dt=previous?Math.min(.2,(now-previous)/1000):0
    elapsed+=dt
    age+=dt
    previous=now
    try{
      live.resize()
      current.draw(age,1,gust)
      if(!layer.classList.contains('ready')){
        layer.classList.add('ready')
        const active=live
        active.sharpen(state.last).catch(error=>{
          if(live===active)console.warn('Úvodní obrazovka zůstane v nižším rozlišení.',error)
        })
        queueNext()
        ready()
      }
      if(elapsed<hold)return
      if(!incoming)queueNext()
      if(!next){elapsed=hold;return}
      const t=Math.min(1,(elapsed-hold)/fade)
      next.draw(elapsed-hold,t*t*(3-2*t),gust)
      if(t>=.5&&state!==incoming)select(incoming)
      if(t===1){
        current=next
        incoming=next=null
        age=elapsed-hold
        elapsed=0
        queueNext()
      }
    }catch(error){fallback(error)}
  }
  return {enter,frame,showPoster}
}
