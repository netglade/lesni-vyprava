import * as T from './vendor/three.module.min.js'
import {clearing,elevation,glen,moisture} from './ecology.js'
import {noise} from './light.js'
import {motionFilter,temporalFilter} from './motion-filter.js'

// One texel per metre, including the full sightline from the walkable edge.
// RGB still drives the original sunbeams. Alpha holds settled moisture.
const airSize=208
export function morningAir(trees){
  const size=airSize,half=size/2,data=new Uint8Array(size*size*4)
  const {smoothstep}=T.MathUtils
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i+.5-half,z=j+.5-half,k=(j*size+i)*4
    const h=elevation(x,z),wet=moisture(x,z),valley=glen(x,z)
    data[k]=Math.round(255*T.MathUtils.clamp(.5+h/16,0,1))
    data[k+1]=Math.round(255*(.57*smoothstep(wet,.50,.90)+.43*valley))
    // Both the altitude and the local drainage matter. Break up the bands
    // along the contours, with broad folds and smaller, elongated wisps.
    const rim=.25*(elevation(x-7,z)+elevation(x+7,z)+elevation(x,z-7)+elevation(x,z+7))
    const basin=smoothstep(rim-h,-.46,.65)
    const fold=noise(x*.105-z*.047,z*.13+x*.042)
    const wisp=noise(.073*x+.049*z,.31*z-.18*x+1.6*fold)
    const damp=smoothstep(wet+.19*valley+.14*basin,.48,.96)
    const air=damp*(1-smoothstep(h,.08,1.67))*(.5+.5*basin)
    const strands=smoothstep(.49*fold+.51*wisp,.18,.7)
    // Strengthen the existing ribbons only inside the wet gully. Keep the
    // gaps between them transparent and feather the change into the banks.
    const ribbon=.38*air*smoothstep(valley,.31,.60)*smoothstep(strands,.02,.22)
    data[k+3]=Math.round(255*Math.min(1,air*(.14+.86*strands)+valley*damp*(.27+.41*strands)+ribbon))
  }
  for(const {type,x,z} of trees)if(type==='briza'){
    const a=Math.floor(x)+half,b=Math.floor(z)+half
    for(let j=Math.max(0,b-8);j<=Math.min(size-1,b+8);j++)
      for(let i=Math.max(0,a-8);i<=Math.min(size-1,a+8);i++){
        const k=(j*size+i)*4+2
        const r=Math.hypot(i+.5-half-x,j+.5-half-z)
        data[k]=Math.min(255,data[k]+Math.round(69*(1-smoothstep(r,1,8))))
      }
  }
  const map=new T.DataTexture(data,size,size)
  map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
  return map
}

// Respond to the open sky over the meadow, not to individual bright leaves.
export function adaptExposure(previous,x,z,dt){
  const target=.84+.18*T.MathUtils.smoothstep(clearing(x,z),4,12)
  if(previous==null)return target
  return T.MathUtils.lerp(previous,target,1-Math.exp(-dt/(target<previous?.74:1.55)))
}

const vert='varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
const common=`
  varying vec2 v;
  uniform float forestMonth;
  uniform sampler2D depth,colorMap;
  uniform vec2 pixel;
  float linearDepth(vec2 p){float z=texture2D(depth,p).r;return (.028*96.)/(96.-z*(96.-.028));}
  float dither(vec2 p){return fract(52.982*.99996*fract(dot(p,vec2(.06711056,.00583715))));}
`
// March through the stationary shadow volume at half resolution. Integrating a
// shifted ray per pixel keeps the god rays aligned with gaps in the branches.
const shafts=common+`
  uniform mat4 world,sunMatrix;
  uniform vec2 fov;
  uniform vec3 sunVector;
  uniform sampler2D sunDepth,airMap;
  vec3 airAt(vec3 p){
    // Keep the original bounds for the sunbeams at the forest edge.
    vec3 profile=texture2D(airMap,clamp(p.xz,-71.5,71.5)/${airSize}.+.5).rgb;
    return vec3(16.*(profile.r-.5),profile.gb);
  }
  void main(){
    vec3 ray=mat3(world)*vec3((v*2.-1.)*fov,-1.);
    float len=clamp(linearDepth(v)*length(ray),.0,41.);
    ray=normalize(ray);
    vec3 eye=world[3].xyz;
    vec3 begin=(sunMatrix*vec4(eye,1.)).xyz*.5+.5;
    vec3 stride=(sunMatrix*vec4(ray,0.)).xyz*.5;
    float facing=max(.0,dot(ray,sunVector)),phase=.065+.51*pow(facing,4.)+1.66*pow(facing,22.);
    float dl=len/float(SAMPLES);
    float t=dither(gl_FragCoord.xy)*dl;
    // Interpolate three air samples along the entire ray. Avoid another
    // texture fetch at every step of the shadow march on mobile GPUs.
    vec3 nearAir=airAt(eye),midAir=airAt(eye+ray*len*.5),farAir=airAt(eye+ray*len);
    float scatter=0.;
    float summerBack=(forestMonth==9.?.5:float(forestMonth>=6.&&forestMonth<=8.))*smoothstep(.72,.975,facing);
    for(int i=0;i<SAMPLES;i++){
      vec3 s=begin+stride*t;
      float lit=step(s.z-.00017,texture2D(sunDepth,s.xy).r);
      float u=t*2./max(.001,len);
      vec3 air=mix(mix(nearAir,midAir,min(1.,u)),farAir,max(0.,u-1.));
      float y=eye.y+ray.y*t-air.x;
      float low=air.y*(1.-smoothstep(.15,2.4,y));
      float glow=(.0225+.012*air.z+.009*low)*(1.-.61*summerBack*smoothstep(.08,.72,air.z));
      float falloff=exp(-.063*t);
      scatter+=lit*falloff*glow*(1.-smoothstep(3.,7.,y));
      t+=dl;
    }
    vec2 h=pixel*1.35;
    vec3 c=(texture2D(colorMap,v+h).rgb+texture2D(colorMap,v-h).rgb+
      texture2D(colorMap,v+vec2(h.x,-h.y)).rgb+texture2D(colorMap,v+vec2(-h.x,h.y)).rgb)*.25;
    c/=1.+.45*max(c.x,max(c.y,c.z));
    gl_FragColor=vec4(max(c-.21,vec3(0.)),scatter*dl*phase);
  }
`
const film=common+`
  uniform vec2 fov;
  #ifdef STEADY
    ${temporalFilter}
    // The walking pass has no macro aperture. Let the compiler discard
    // the depth-of-field loop and photo branches from this program.
    const float focus=.38,aperture=0.;
  #else
    uniform float focus,aperture;
  #endif
  uniform sampler2D atmosphere;
  uniform sampler2D airMap;
  uniform mat4 world;
  uniform vec3 sunVector;
  uniform float weight,exposure;
  // Integrate up to the visible surface at full resolution, independently
  // of the blurred shafts. No haze leaks over a nearby trunk or a mushroom.
  vec3 groundMist(vec3 rgb,float depthZ){
    vec3 ray=mat3(world)*vec3((v*2.-1.)*fov,-1.);
    float span=min(43.,depthZ*length(ray))-2.8;
    ray=normalize(ray);
    vec3 eye=world[3].xyz;
    if(span<=0.||min(eye.y,eye.y+ray.y*(span+2.8))>4.)return rgb;
    float stepSize=span/float(AIR_STEPS);
    float column=0.;
    for(int i=0;i<AIR_STEPS;i++){
      float t=2.8+(float(i)+.5)*stepSize;
      vec3 p=eye+t*ray;
      vec4 site=texture2D(airMap,p.xz/${airSize}.+.5);
      float h=p.y-16.*(site.r-.5);
      float layer=1.-smoothstep(.14+.52*site.a,1.05+1.54*site.a,h);
      column+=layer*site.a*smoothstep(2.8,7.5,t);
    }
    float sun=pow(max(0.,dot(ray,sunVector)),6.);
    vec3 colour=mix(vec3(.155,.211,.221),vec3(.302,.274,.197),sun);
    float density=forestMonth==11.?.096:.079;
    return mix(rgb,colour,1.-exp(-density*stepSize*column));
  }
  float horizon(float center,vec2 d,float span){
    vec2 delta=vec2(center-linearDepth(v+d),center-linearDepth(v-d))/span;
    vec2 k=clamp(delta*2.,-1.,1.)*(1.-smoothstep(.42,1.8,abs(delta)));
    return max(0.,k.x+k.y-.083);
  }
  void main(){
    float dist=linearDepth(v);
    float dof=abs(focus-dist);
    if(focus<0.){
      float plane=linearDepth(vec2(.5));
      dof=abs(plane-dist)/max(.26,dist);
    }
    float coc=smoothstep(.058,.54,dof)*aperture;
    vec4 center=texture2D(colorMap,v);
    #ifdef STEADY
      bool fruit=abs(center.a-254./255.)<.0015;
      if(fruit)center.a=1.;
      float mask=0.;
      vec3 span=vec3(0.);
    #endif
    vec3 sum=center.rgb;
    float n=1.;
    if(coc>.12){
      int taps=focus<0.?16:24;
      for(int i=1;i<=taps;i++){
        float q=float(i),angle=q*2.399963;
        vec2 offset=vec2(cos(angle),sin(angle))*pixel*sqrt(q)*coc*inversesqrt(float(taps));
        vec2 p=v+offset;
        float d=linearDepth(p);
        float w=1.-.91*smoothstep(.02,.13,dist-d);
        if(focus>=0.){
          // Exclude the sharp cap and glove from background blur. Two layers
          // well behind the subject can still blur into each other.
          float occluder=smoothstep(.012,.075,dist-d)*(1.-smoothstep(.08,.47,d-focus));
          w=(1.-occluder)*(1.-.45*q/float(taps));
        }
        sum+=w*texture2D(colorMap,p).rgb;n+=w;
      }
    }
    vec3 rgb=sum/n;
    if(coc<(focus<0.?.2:.85)){
      // Four bilinear taps cover the 3x3 neighbourhood. The eight-sample
      // still keeps its original radius and sharpening.
      vec2 k=pixel*(focus<0.?1.035:.69);
      vec4 a=texture2D(colorMap,v+k),b=texture2D(colorMap,v-k);
      vec4 c=texture2D(colorMap,v+vec2(k.x,-k.y)),d=texture2D(colorMap,v+vec2(-k.x,k.y));
      vec3 blur=.25*(a.rgb+b.rgb+c.rgb+d.rgb);
      vec3 detail=rgb-blur;
      vec3 sharp=clamp(.21*detail,-.24*rgb,.37*rgb+.003);
      if(focus<0.)rgb+=sharp;
      else{
        vec4 lo=min(center,min(min(a,b),min(c,d))),hi=max(center,max(max(a,b),max(c,d)));
        vec3 Y=vec3(.2126,.7152,.0722);
        float edge=dot(hi.rgb-lo.rgb,Y)/(.025+dot(hi.rgb,Y));
        float fine=1.-lo.a;
        float contrast=smoothstep(.29,.74,edge);
        float blend=max(contrast,.86*fine);
        float strength=.34+.32*fine;
        #ifdef STEADY
          // Keep the existing sharp pass on solid surfaces and on fruit.
          // Against bright sky, blend in approximate perceptual space to
          // keep a few white texels from washing out the whole branch.
          if(!fruit){
            float distant=smoothstep(1.,5.,dist);
            mask=max(fine,contrast*distant);
            vec3 root=sqrt(max(rgb,vec3(0.)));
            vec3 soft=.25*(sqrt(a.rgb)+sqrt(b.rgb)+sqrt(c.rgb)+sqrt(d.rgb));
            vec3 filtered=mix(root,soft,.49+.23*fine);
            span=sqrt(hi.rgb)-sqrt(lo.rgb);
            rgb+=mix(mix(sharp,-strength*detail,blend),filtered*filtered-rgb,mask);
          }else{
            rgb+=mix(sharp,-strength*detail,blend);
          }
        #else
        rgb+=mix(sharp,-strength*detail,blend)*(1.-smoothstep(.0,.85,coc));
        #endif
      }
    }
    float seed=dither(gl_FragCoord.xy);
    float ao=0.;
    if(dist<15.&&coc<2.){
      float a=seed*1.57;
      vec2 r=vec2(cos(a),sin(a));
      for(int i=1;i<=4;i++){
        float radius=(float(i)*2.34)*clamp(.65/dist+.62,.6,1.7);
        ao+=horizon(dist,r*pixel*radius,dist*radius*pixel.y*3.7);
        r=mat2(.383,.924,-.924,.383)*r;
      }
      rgb*=1.-min(.47,ao*.12)*(focus<0.?1.:1.-smoothstep(.65,2.,coc));
    }
    vec4 mist=texture2D(atmosphere,v)*.28;
    for(int i=0;i<8;i++){
      float a=float(i)*2.39996;
      vec2 r=vec2(cos(a),sin(a))*pixel;
      mist+=texture2D(atmosphere,v+r*(2.+float(i)*.56))*.09;
    }
    rgb=groundMist(rgb,dist);
    // Roll off diffuse glare while keeping the bright core of a sunbeam.
    mist.a*=mix(.72,1.,smoothstep(.095,.46,mist.a));
    vec3 glow=forestMonth==11.?vec3(.971,.815,.634):vec3(1.,.846,.594);
    rgb+=mist.a*glow*smoothstep(.25,1.22,dist)+mist.rgb*.054;
    rgb*=1.-.235*smoothstep(.17,.78,length(v-.5));
    // Soft shoulder for sunlit bark, a little cool skylight in deep shade.
    rgb*=vec3(1.055,1.048,1.046)*exposure;
    rgb=mix(vec3(dot(rgb,vec3(.2126,.7152,.0722))),rgb,.936);
    rgb+=vec3(.001,.002,.0034);
    rgb=mix(rgb,.38+.618*(1.-exp(-(rgb-.38)*1.62)),step(vec3(.38),rgb));
    rgb+=vec3((seed-.5)*.0031);
    #ifdef STEADY
      gl_FragColor=resolveFrame(rgb,dist,mask,span);
    #else
      gl_FragColor=vec4(rgb,weight);
      #include <colorspace_fragment>
    #endif
  }`

export function macroLens(renderer,light,trees){
  const quad=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),type:hdr?T.HalfFloatType:T.UnsignedByteType})
  if(!hdr)target.texture.colorSpace=T.SRGBColorSpace
  const atmosphere=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr?T.HalfFloatType:T.UnsignedByteType})
  const album=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr?T.HalfFloatType:T.UnsignedByteType})
  if(!hdr)album.texture.colorSpace=T.SRGBColorSpace
  const uniforms={airMap:{value:morningAir(trees)},exposure:{value:null},weight:{value:1},photo:{value:album.texture},colorMap:{value:target.texture},depth:{value:target.depthTexture},focus:{value:.4},aperture:{value:0},pixel:{value:new T.Vector2()},
    atmosphere:{value:atmosphere.texture},world:{value:null},fov:{value:new T.Vector2()},sunDepth:light.sunDepth,sunVector:light.sunVector,sunMatrix:light.sunMatrix,forestMonth:light.forestMonth}
  const create=(fragmentShader,defines={})=>new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,vertexShader:vert,fragmentShader,defines})
  const coarse=matchMedia('(pointer:coarse)').matches
  const air={AIR_STEPS:coarse?8:14}
  const fog=create(shafts,{SAMPLES:coarse?15:25}),final=create(film,air)
  const history=motionFilter(uniforms),walking=create(film,{...air,STEADY:1})
  const present=create(`varying vec2 v;uniform sampler2D displayMap;
    void main(){gl_FragColor=vec4(texture2D(displayMap,v).rgb,1.);}`)
  uniforms.displayMap={value:null}
  const plane=new T.PlaneGeometry(2,2),mesh=new T.Mesh(plane,fog)
  const copy=create(`varying vec2 v;uniform sampler2D photo;
    void main(){
      gl_FragColor=vec4(texture2D(photo,v).rgb,1.);
      #include <colorspace_fragment>
    }`)
  // Probe one depth texel only after the CPU ray has hit a mushroom. This
  // respects the real alpha cutouts of the ferns as well as trunks and rocks.
  const pixel=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const gl=renderer.getContext()
  uniforms.probe={value:new T.Vector3()}
  const check=create(common+`
    uniform vec3 probe;
    void main(){
      if(linearDepth(probe.xy)<probe.z-.004)discard;
      gl_FragColor=vec4(1.);
    }`)
  let warm=false
  const pending=new Map()
  function drawProbe(query){
    const saved=mesh.material
    mesh.material=check
    renderer.setRenderTarget(pixel)
    if(query)gl.beginQuery(gl.ANY_SAMPLES_PASSED,query)
    try{renderer.render(quad,camera)}finally{
      if(query)gl.endQuery(gl.ANY_SAMPLES_PASSED)
      renderer.setRenderTarget(null);mesh.material=saved
    }
  }
  // Ask whether the single fragment survived. Never read a pixel or wait
  // for the GPU on the input or animation thread.
  function unobscured(u,v,d,channel){
    // At most one outstanding test per ray (hover, reticle click, pointer).
    pending.get(channel)?.(false)
    const query=gl.createQuery()
    if(!query)return Promise.resolve(false)
    uniforms.probe.value.set(u,v,d)
    drawProbe(query)
    return new Promise(resolve=>{
      function finish(visible){
        cancelAnimationFrame(frame)
        pending.delete(channel)
        gl.deleteQuery(query)
        resolve(visible)
      }
      function poll(){
        if(gl.isContextLost())finish(false)
        else if(gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))finish(gl.getQueryParameter(query,gl.QUERY_RESULT))
        else frame=requestAnimationFrame(poll)
      }
      let frame=requestAnimationFrame(poll)
      pending.set(channel,finish)
    })
  }
  // Progressive 8-sample coverage for needles and fine blades in still photos.
  const offsets=[[-7,1],[1,-3],[5,7],[-3,-7],[-5,5],[3,-5],[-1,3],[7,-1]]
  let samples=0,last='',lastTime=0
  function show(){
    mesh.material=copy;renderer.setRenderTarget(null);renderer.render(quad,camera)
  }
  quad.add(mesh)
  return {
    unobscured,
    // Use the finished post-processing buffers for a report instead of redrawing the forest.
    redraw(){renderer.render(quad,camera)},
    render(scene,eye,{focus,amount},size){
      const still=focus<0
      // When picking at reduced resolution, keep the expensive blur at scene
      // size too. Reuse the photo buffer in place of the two walking buffers.
      const scaledPick=!still&&!light.steady.value&&
        (size.x!==renderer.domElement.width||size.y!==renderer.domElement.height)
      const time=light.time.value,delta=time-lastTime,dt=T.MathUtils.clamp(delta,0,.1)
      lastTime=time
      uniforms.exposure.value=adaptExposure(uniforms.exposure.value,eye.position.x,eye.position.z,dt)
      if(!light.steady.value)history.reset(still||scaledPick)
      if(still){
        const p=eye.position,r=eye.rotation
        const current=[p.x,p.y.toFixed(5),p.z,r.x,r.y,eye.fov,size.x,size.y].join(',')
        if(current!==last){last=current;samples=0}
        if(samples===offsets.length){show();return}
        const [u,v]=offsets[samples]
        eye.projectionMatrix.elements[8]+=u/(8*size.x)
        eye.projectionMatrix.elements[9]+=v/(8*size.y)
      }else if(last){last='';samples=0}
      if(still||scaledPick)album.setSize(size.x,size.y)
      else if(album.width!==1||album.height!==1)album.setSize(1,1)
      target.setSize(size.x,size.y)
      atmosphere.setSize(Math.ceil(size.x*.5),Math.ceil(size.y*.5))
      uniforms.pixel.value.set(1/size.x,1/size.y)
      uniforms.focus.value=focus
      uniforms.aperture.value=Math.min(13,size.y*.013)*amount
      renderer.setRenderTarget(target);renderer.render(scene,eye)
      // Compile the probe with a valid depth texture during the loading frame.
      if(!warm){drawProbe();warm=true}
      uniforms.world.value=eye.matrixWorld
      uniforms.fov.value.set(1/eye.projectionMatrix.elements[0],1/eye.projectionMatrix.elements[5])
      mesh.material=fog;renderer.setRenderTarget(atmosphere);renderer.render(quad,camera)
      if(light.steady.value){
        const output=history.next(eye,size,delta,light.windStrength.value)
        mesh.material=walking;renderer.setRenderTarget(output);renderer.render(quad,camera)
        uniforms.displayMap.value=output.texture
        mesh.material=present;renderer.setRenderTarget(null);renderer.render(quad,camera)
        return
      }
      mesh.material=final
      uniforms.weight.value=still?1/(samples+1):1
      final.transparent=still
      if(still||scaledPick){
        if(still)eye.updateProjectionMatrix()
        renderer.setRenderTarget(album)
        const prev=renderer.autoClear
        renderer.autoClear=!still||samples===0
        renderer.render(quad,camera);renderer.autoClear=prev
        if(still)samples++
        show()
      }else{
        renderer.setRenderTarget(null);renderer.render(quad,camera)
      }
    },
    dispose(){
      for(const finish of pending.values())finish(false)
      history.dispose();walking.dispose();present.dispose();uniforms.airMap.value.dispose();check.dispose();pixel.dispose();album.dispose();copy.dispose();target.dispose();atmosphere.dispose();fog.dispose();final.dispose();plane.dispose()
    }
  }
}
