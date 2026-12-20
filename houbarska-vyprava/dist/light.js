import {soilSampling,fadeRadius} from './soil-sampling.js'
import {floorSample} from './litter-field.js'
import {sprigVertex} from './conifers.js'
import {leafLight} from './leaf-light.js'
import {screenRank} from './vegetation-lod.js'
import {groundRain,rainReflection} from './rain.js'
import {woodLighting} from './bark.js'
import {contact} from './sunlight.js'
import {projectedFruit} from './fruit-shadow.js'
import * as T from './vendor/three.module.min.js'
import {random,moisture,pathDist,opening} from './ecology.js'

// The ground shares one sampler between contact (RG) and tiled noise (B).
// Its dimensions must be a whole number of 256 x 256 noise tiles.
const shadeSize=12*256
export function makeShade(world){
  const c=document.createElement('canvas'),s=shadeSize
  c.width=c.height=s
  const p=c.getContext('2d')
  p.fillStyle='#ff0';p.fillRect(0,0,s,s)
  p.translate(s/2,s/2);p.scale(s/144,s/144)
  function shadow(x,z,r,d,ink='0,0,0'){
    const g=p.createRadialGradient(x,z,0,x,z,r)
    g.addColorStop(0,'rgba('+ink+','+d+')');g.addColorStop(.38,'rgba('+ink+','+(d*.53)+')');g.addColorStop(1,'rgba('+ink+',0)')
    p.fillStyle=g;p.fillRect(x-r,z-r,r*2,r*2)
  }
  // Mushroom shadows affect only red. Subsequent black shadows darken both
  // channels, so green preserves the ground cover without mushroom halos.
  for(const {x,z,scale} of world.finds)shadow(x,z,.18*scale,.29,'0,255,0')
  for(const {x,z,r} of world.trees){shadow(x,z,r*3.42,.61);shadow(x,z,r*1.64,.63)}
  for(const {x,z,r} of world.rocks){shadow(x,z,r*2.785,.445);shadow(x,z,r*1.495,.505)}
  const map=new T.CanvasTexture(c);map.flipY=false
  function finish(){
    // Stamp the noise once after all shadows. Add blue without reading back
    // the full canvas or allocating a seventeenth texture unit for the soil.
    const tile=document.createElement('canvas')
    tile.width=tile.height=256
    const ink=tile.getContext('2d'),image=ink.createImageData(256,256)
    for(let i=0;i<grainData.length;i++){
      image.data[4*i+2]=grainData[i]
      image.data[4*i+3]=255
    }
    ink.putImageData(image,0,0)
    p.save()
    p.resetTransform()
    p.globalCompositeOperation='lighter'
    p.fillStyle=p.createPattern(tile,'repeat')
    p.fillRect(0,0,s,s)
    p.restore()
    map.needsUpdate=true
  }
  return {map,shadow,finish}
}

// CPU counterpart of noise2 below. Sample the same texels as the terrain
// shader so close-up shoots follow the green swath across several finds.
const grainData=new Uint8Array(256*256),rand=random(7615)
for(let n=0;n<grainData.length;n++)grainData[n]=rand()*255
const sample=(i,j)=>grainData[(i&255)+256*(j&255)]/255
const {lerp,smoothstep}=T.MathUtils
export function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),u=smoothstep(x-i,0,1),v=smoothstep(z-j,0,1)
  return lerp(lerp(sample(i,j),sample(i+1,j),u),lerp(sample(i,j+1),sample(i+1,j+1),u),v)
}
// Match the slow moisture and stand-density gradients in GROUND. The
// three fractions denote dry needles, mixed duff and wet moss cushions.
export function litterWeights(x,z,wet,stand,pine,gust=noise(x*.68,z*.68),trough=noise(x*1.81,z*1.81)){
  const basin=noise(x*.291-z*.073,z*.291+x*.073)
  const water=wet+.124*(basin-.5)+.086*(gust-.5)+.052*(trough-.5)
  const dry=smoothstep(stand,.335,.756)*(1-smoothstep(water,.22,.476))*(1-.66*pine)
  const damp=smoothstep(water+.094*(stand-.45)-.035*pine,.465,.72)
  return [dry*(1-damp),(1-dry)*(1-damp),damp]
}

export function mossCover(x,z,month,trees){
  const wet=moisture(x,z),woodland=1-opening(x,z)
  if(wet<.26||pathDist(x,z)<.76||!woodland)return 0
  const autumn=Math.max(0,month-8)/3
  const tufts=noise(x*.76,z*.76)*.52+wet*.43+noise(x*3.8,z*3.8)*.16
  const damp=noise(x*.53,z*.53)*.56+noise(x*1.45,z*1.45)*.26+noise(x*4,z*4)*.12+
    wet*.4-.15-autumn*.09
  const general=woodland*smoothstep(wet,.36,.63)*smoothstep(tufts,.49,.69)*smoothstep(damp,.32,.54)
  if(!trees)return general
  const [leaves,fir,needles,stand]=floorSample(trees,x,z)
  const cover=fir+needles-fir*needles
  if(cover<.015)return general

  // The cut-outs use the same metre-scale masks as the shader. Ignore
  // individual loose needles and estimate the mean colour of the scans.
  const pine=smoothstep(needles-.47*fir,.12,.86)
  const gust=noise(x*.68,z*.68),trough=noise(x*1.81,z*1.81)
  const fleck=noise(x*12.7,z*12.7),grain=noise(x*4.44,z*4.44)
  const drift=.48*gust+.29*trough+.16*grain+.07*fleck
  const settled=smoothstep(cover+.79*(drift-.5)+.04-leaves*(.075+.13*autumn),.105,.74)
  if(!settled)return general
  const [dry,mixed,moss]=litterWeights(x,z,wet,stand,pine,gust,trough)
  const edge=.056+.28*gust+.31*trough+.24*grain+.17*wet+.065*fleck
  const base=dry*smoothstep(edge,.705,.824)+mixed*smoothstep(edge+.018,.535,.74)
  let cushions=0
  if(moss>0){
    const clods=noise(x*2.84+trough*.87,z*4.63-gust*.87)
    const u=x+(trough-.5)*.24,v=z+(clods-.5)*.24
    const hills=noise(u*1.16+6.7,v*1.16-3.1)
    const lobes=noise((.8*u-.6*v)*3.13-2.2,(.6*u+.8*v)*3.13+9.3)
    const sponge=.38*hills+.23*lobes+.19*gust+.12*grain+.08*clods
    const level=sponge+.023+.16*(wet-.41)-.068*pine
    cushions=moss*smoothstep(level+.12*(fleck-.5)-.007,.335,.518)
  }
  return lerp(general,woodland*(base+cushions)*smoothstep(wet,.26,.53),settled)
}

export function grain(){
  const map=new T.DataTexture(grainData,256,256,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  return map
}

// Evaluate the same wind at the branch and at the point where a sun ray
// crosses the upper canopy. The solid trunk shadows stay registered.
const breeze=`
uniform float windStrength,windLag;
// A delayed second sample lets the pressure front cross a stand without
// moving the root, and makes the contribution independent of the camera.
float localWind(vec3 p){
  float delay=.5+.46*sin(dot(p.xz,vec2(.176,.075))-.044*p.y);
  return mix(windStrength,windLag,delay);
}
float bendWind(vec3 p,float t){
  float flow=dot(p.xz,vec2(.41,.174))-.071*p.y;
  return localWind(p)*(.78+.20*sin(2.05*t-flow)+.11*sin(t*3.23-.67*flow));
}
vec2 breeze(vec3 p,float t){
  float wave=sin(t*1.03+dot(p.xz,vec2(.38,.47))+.17*p.y);
  float gust=.69+.31*sin(.47*t+.18*p.x-.27*p.z);
  return vec2(wave,gust);
}`
export const lighting=contact+breeze+`
uniform sampler2D shade,noiseMap,crownCover;
uniform mat4 crownMatrix;
uniform float time,autumn,forestMonth;
bool summer(){return forestMonth>=6.&&forestMonth<=8.;}
float noise2(vec2 q){
  vec2 i=floor(q),f=fract(q);
  f=f*f*(3.-2.*f);
  #if defined(GROUND) && !defined(MODEL_STUDIO)
    // The centre of the contact map coincides with a noise tile boundary.
    return texture2D(shade,(i+f+.5)/${shadeSize}.+.5).b;
  #else
    return texture2D(noiseMap,(i+f+.5)/256.).r;
  #endif
}
float canopy(vec2 v){
  vec2 crown=v+sunVector.xz*(9./sunVector.y);
  vec2 wind=breeze(vec3(crown.x,9.,crown.y),time);
  float drift=bendWind(vec3(crown.x,9.,crown.y),time);
  vec2 tips=v-vec2(1.,.43)*(.018*wind.x*wind.y+.153*drift);
  float n=.46*noise2(v*.41)+.29*noise2(tips*1.34)+.17*noise2(tips*3.8)+.08*noise2(tips*10.);
  float clearing=1.-smoothstep(4.,10.,length(v-vec2(0.,-8.)));
  return smoothstep(.29,.64,n+clearing*.29);
}
vec3 exposed(vec3 c,vec3 p){
  #ifdef MODEL_STUDIO
    return c;
  #endif
  float d=distance(cameraPosition,p);
  float glare=max(0.,dot(normalize(p-cameraPosition),sunVector));
  float up=smoothstep(.18,.86,(p.y-cameraPosition.y)/max(.01,d));
  float density=forestMonth==11.?mix(.00072,.00031,up):mix(.00048,.00024,up);
  float tau=density*d*d;
  // Keep the first trees clear. Beyond the middle distance, let silhouettes
  // converge on the sky colour before the outer forest is culled.
  float ridge=smoothstep(.45,3.8,min(cameraPosition.y,p.y));
  tau*=mix(.28-.14*ridge,1.09,smoothstep(6.,54.+6.*ridge,d));
  float mist=1.-exp(-tau);
  vec3 air=forestMonth==11.?mix(vec3(.296,.377,.412),vec3(.572,.54,.457),pow(glare,4.)):
    mix(vec3(.255,.355,.39),vec3(.56,.546,.458),pow(glare,4.));
  air*=.75+.3*smoothstep(-1.,7.,p.y);
  return mix(c,air,mist);
}
float sunAt(vec3 p,vec3 normal){
  vec2 q=p.xz-sunVector.xz*p.y/sunVector.y;
  float light=sunlightAt(p,normal)*(.15+.85*canopy(q));
  #if !defined(WOOD) && !defined(MODEL_STUDIO) && !defined(NO_CROWN_COVER)
    // Compare the local silhouette with the surrounding canopy to retain
    // bright gaps between high branches without darkening an entire stand.
    vec2 projected=(crownMatrix*vec4(p,1.)).xy*.5+.5;
    float upper=textureLod(crownCover,projected,1.98).r;
    float broad=textureLod(crownCover,projected,4.35).r;
    float veil=clamp(1.01+.80*broad-.98*upper,.40,1.15);
    light*=mix(1.,veil,.28);
  #endif
  #ifdef WOOD
    light*=1.-.49*smoothstep(3.,10.,p.y);
  #endif
  #ifdef MODEL_STUDIO
    return .38*light+.10;
  #else
    return light;
  #endif
}
vec3 lambert(vec3 base, vec3 norm, float direct,float ao,float scatter){
  float nr=dot(norm,sunVector);
  float d=max(.0,nr)*.89+.12+scatter*max(.0,-nr);
  #ifdef MODEL_STUDIO
    vec3 bounce=mix(vec3(.45,.44,.407),vec3(.75,.828,.94),norm.y*.5+.5);
    vec3 key=vec3(1.67,1.435,1.06)*sqrt(d)*direct;
  #else
    vec3 bounce=mix(vec3(.403,.437,.365),vec3(.659,.752,.891),norm.y*.5+.5);
    vec3 key=(forestMonth==11.?vec3(1.73,1.47,1.115):vec3(1.86,1.58,1.16))*sqrt(d)*direct;
  #endif
  return base*(bounce*ao+key*(.26+.74*ao));
}
`

// The standard Three materials share these uniform objects with the forest,
// including the frozen clock used for all eight samples of a photograph.
export function forestLight(shader,light){
  for(const name of ['sunMatrix','sunDepth','sunPixel','sunVector','shade','noiseMap','time','windStrength','windLag'])
    shader.uniforms[name]=light[name]
  if(light.forestMonth)shader.uniforms.forestMonth=light.forestMonth
  // The model atlas also uses the standard mushroom material, without a forest.
  if(light.crownCover){
    shader.uniforms.crownCover=light.crownCover
    shader.uniforms.crownMatrix=light.crownMatrix
  }else shader.defines={...shader.defines,NO_CROWN_COVER:1}
  shader.fragmentShader=lighting+shader.fragmentShader
}

const vert=breeze+`
varying vec3 wp,tint,N;
varying vec2 tex;
uniform float time;
attribute vec3 tone;
#ifdef SEPTEMBER
  attribute vec3 autumnTone;
  varying vec3 fallTint;
#endif
#ifdef GROUND
  ${soilSampling}
  float bedDetail(vec4 bed){return bed.r+.058*bed.g;}
  varying vec4 reliefBed;
  attribute float stand;
  attribute vec2 wear;
  attribute vec4 grove;
  varying vec4 habitat;
  varying vec2 tread;
  varying float standDensity;
#endif
#ifdef TIPS
  ${sprigVertex}
  uniform vec2 sprigBlend;
#endif
#if defined(LEAF) || defined(TIPS)
  attribute float flex;
#endif
#ifdef WOOD
  attribute vec4 barkInfo;
  varying vec4 foot;
#endif
void main(){
  wp=position;N=normal;tint=tone;tex=uv;
  #ifdef SEPTEMBER
    fallTint=autumnTone*2.5;
  #endif
  #ifdef GROUND
    standDensity=stand;
    tread=wear;
    #ifdef MODEL_STUDIO
      habitat=vec4(0.);
    #else
      habitat=grove;
    #endif
    reliefBed=vec4(0.);
  #endif
  // The model atlas has no moving patch or soil map.
  #if defined(GROUND) && !defined(MODEL_STUDIO)
    float mound=mossHeight(wp.xz);
    wp.y+=mound;
    reliefBed.x=min(1.,mound/.058);
    float blend=soilFade(wp.xz);
    if(blend>0.){
      vec2 i=floor(wp.xz*cellsPerMetre+.5);
      vec4 bed=soilVertex(i);
      vec2 dx=vec2(1.,0.),dz=dx.yx;
      vec2 rise=vec2(bedDetail(soilVertex(i+dx))-bedDetail(soilVertex(i-dx)),
                     bedDetail(soilVertex(i+dz))-bedDetail(soilVertex(i-dz)));
      wp.y+=blend*bed.r;
      float detail=1.-smoothstep(1.05,${fadeRadius},distance(wp.xz,soilEye));
      N.xz-=rise*(.5*cellsPerMetre*detail*N.y);
      // A concave crease loses diffuse skylight. Use a longer baseline
      // than the normal, so a gently rounded top stays softly lit.
      float rim=bedDetail(soilVertex(i+3.*dx))+bedDetail(soilVertex(i-3.*dx))+
                bedDetail(soilVertex(i+3.*dz))+bedDetail(soilVertex(i-3.*dz));
      float shade=smoothstep(.002,.026,.25*rim-bedDetail(bed));
      reliefBed=mix(reliefBed,vec4(bed.gba,shade),detail);
    }
  #endif
  #ifdef WOOD
    foot=barkInfo;
  #endif
  #if defined(LEAF) || defined(TIPS)
    #ifdef TIPS
      // Stable even when frustum culling repacks the instance buffer. The
      // last tuft uses its own vertices after all the original fans.
      if(sprigBlend.x>0.){
        float rank=fract(dot(sprigRoot.xyz,vec3(13.71,7.53,19.37)));
        if((rank<sprigBlend.x)!=(float(gl_VertexID)>=sprigBlend.y)){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
      }
      mat3 basis=frame();
      wp=sprigPosition(basis);
      N=basis*normal;
      tint*=sprigTint.rgb;
      float weight=sprigRoot.w+flex*.52*min(1.,sprigAxis.w);
    #else
      tint*=2.5;
      float weight=flex*1.4167;
    #endif
  #endif
  #if defined(LEAF) || defined(TIPS) || defined(WOOD)
    // Wood, shoots and twigs share a slow bend where they join. Low trunks
    // are fixed. The tips have a second, faster response proportional to flex.
    vec3 rest=wp;
    float push=bendWind(rest,time);
    wp.xz+=vec2(.19,.081)*smoothstep(4.,17.,rest.y)*push;
  #endif
  #if defined(LEAF) || defined(TIPS)
    #ifdef TIPS
      float spring=.84,rate=2.57,rustle=.062;
    #else
      vec2 cell=floor(tex*4.);
      float tile=cell.x+(3.-cell.y)*4.;
      bool birch=tile==3.||tile==8.||tile==9.||tile==13.;
      bool oak=tile==6.||tile==7.||tile==14.;
      float spring=birch?1.13:(oak?.58:.83);
      float rate=birch?4.12:(oak?2.36:3.26);
      float rustle=birch?.245:(oak?.088:.155);
    #endif
    vec2 breezeAtRest=breeze(rest,time);
    float phase=dot(rest,vec3(-.84,.32,-.36));
    float sweep=sin(time*rate+phase);
    float flutter=sin(time*(rate*2.35)+dot(rest,vec3(3.21,4.35,1.82)));
    float drift=.010*breezeAtRest.x*breezeAtRest.y;
    float reach=weight*spring*(.57+.43*smoothstep(.15,8.,rest.y));
    float lean=drift+push*(.133+.061*sweep+.10*rustle*flutter);
    float rise=drift*.25+push*(.026*sweep+.12*rustle*flutter);
    wp+=reach*vec3(lean,rise,.43*lean+.05*push*rustle*flutter);
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const frag=lighting+`
#ifdef WOOD
  varying vec4 foot;
#endif
uniform sampler2D moss,surface,leaves,ground,groundN,bark,barkN,trail,trailN,needles,needlesN,oak,litter,opacityMap;
varying vec3 wp,tint,N;
varying vec2 tex;
${leafLight}
#ifdef GROUND
${rainReflection}
uniform sampler2D fibreMap;
uniform bool steady;
#ifdef FLOOR_CONTACT
  uniform sampler2D seams;
  uniform vec2 seamCentre;
#endif
#ifdef ROOT_CONTACTS
  uniform vec4 roots[ROOT_CONTACTS];
  uniform int rootCount;
  ${projectedFruit}
#endif
varying float standDensity;
varying vec4 reliefBed;
varying vec2 tread;
varying vec4 habitat;

// Two rotated copies of the needle scan. The alpha channel represents
// loose needles above the compacted layers and determines their overlap.
vec4 crossedFibres(vec2 uv,vec2 gx,vec2 gy,mat2 turn,float fusion,float detail,out vec2 rake){
  vec4 a=textureGrad(fibreMap,uv,gx,gy);
  rake=vec2(0.);
  if(detail==0.)return a;
  vec2 rotated=turn*(uv+vec2(.352,.685))*1.12;
  vec2 rx=turn*gx,ry=turn*gy;
  vec4 b=textureGrad(fibreMap,rotated,rx,ry);
  float pick=smoothstep(.24,.76,fusion+(a.a-b.a)*.39);
  vec2 ds=vec2(.00133,0.);
  // Only the visible layer needs its two offset height samples.
  if(pick>.001){
    vec2 h=vec2(textureGrad(fibreMap,uv+ds.xy,gx,gy).g,textureGrad(fibreMap,uv+ds.yx,gx,gy).g);
    rake+=pick*(a.g-h);
  }
  if(pick<.999){
    vec2 h=vec2(textureGrad(fibreMap,rotated+ds.xy,rx,ry).g,textureGrad(fibreMap,rotated+ds.yx,rx,ry).g);
    rake+=(1.-pick)*((b.g-h)*turn);
  }
  rake*=detail;
  return mix(a,mix(b,a,pick),detail);
}
#endif
#ifdef WOOD
  ${woodLighting}
#endif
#ifdef STAND_FADE
  uniform float standFade;
  ${screenRank}
#endif
void main(){
  #ifdef STAND_FADE
    if(standFade>0.&&screenRank()<standFade)discard;
  #endif
  vec3 norm=normalize(N);
  vec2 q=wp.xz;
  vec2 shadePair=texture2D(shade,q*(1./144.)+.5).rg;
  float ao=shadePair.r;
  vec3 c;
  #ifdef GROUND
    ao=shadePair.g;
    vec2 soil=vec2(q.x,-q.y);
    vec2 bedUV=soil*.452;
    vec3 rich=texture2D(ground,bedUV).rgb;
    // A broad, fixed warp keeps individual moss fibres still as the ground
    // texture changes mip levels at grazing angles.
    vec2 mossUV=q*.46+.02*textureLod(ground,bedUV,4.).rg;
    vec3 green=textureGrad(moss,mossUV,dFdx(q)*.55,dFdy(q)*.55).rgb;
    vec3 fall=texture2D(litter,soil*.72).rgb;

    float meadow=habitat.z*(1.-.67*standDensity),dell=habitat.w;
    float birch=habitat.x*(1.-dell),oak=habitat.y;
    // The green and blue vertex channels carry wind-blown deposits from
    // individual spruces and pines. Both can contribute in a mixed stand.
    float cover=tint.g+tint.b-tint.g*tint.b;
    float pine=smoothstep(.12,.86,tint.b-.47*tint.g);
    float gust=noise2(q*.68);
    float trough=noise2(q*1.81);
    float fleck=noise2(q*12.7);
    float grain=noise2(q*4.44);
    float drift=.48*gust+.29*trough+.16*grain+.07*fleck;
    vec2 warp=vec2(gust-.5,trough-.5)*vec2(.078,.033);
    // Keep the registered normal and albedo maps in the same frame.
    // The finer, darker short needles are visible in the spruce stands.
    mat2 turn=mat2(.8,.6,-.6,.8);
    vec2 firUV=turn*(soil+warp)*.676;
    vec2 pineUV=(soil-warp)*.484+vec2(.23,.52);
    vec2 fx=dFdx(firUV)*.81,fy=dFdy(firUV)*.81;
    vec2 px=dFdx(pineUV)*.86,py=dFdy(pineUV)*.86;
    vec3 firNeedles=vec3(0.),pineNeedles=vec3(0.);
    if(pine<1.)firNeedles=textureGrad(needles,firUV,fx,fy).rgb;
    if(pine>0.)pineNeedles=textureGrad(needles,pineUV,px,py).rgb;
    vec3 fresh=mix(firNeedles,pineNeedles,pine);
    float tufts=noise2(q*.76)*.52+tex.y*.43+noise2(q*3.8)*.16+green.g*.18;
    float mossFactor=smoothstep(.43,.75,tufts+.12*dell)*(1.-.92*meadow);
    float n=noise2(q*.53)*.56+noise2(q*1.45)*.26+noise2(q*4.)*.12+rich.g*.18;
    // Break the verge into tongues of humus. Even the faintest stretches
    // retain a narrow, legible core where feet keep the litter moving.
    float edge=tex.x+.34*(n-.52)+.18*(grain-.5)+.132*(fleck-.5)+.16*(fresh.r-.4);
    float shoulder=smoothstep(.13,.56,edge);
    float fade=tread.x*smoothstep(.17,.72,.52*trough+.31*grain+.17*fleck);
    float path=(1.-smoothstep(.29,.69,edge))*(1.-fade*(.35+.46*shoulder));
    float dry=1.-smoothstep(.27,.633,n+tex.y*.4-.15-autumn*.09);
    // Half of October's additional litter has settled by September.
    float deposit=forestMonth==9.?2./9.:autumn*autumn;
    float autumnLeaves=clamp(.05+.85*deposit+smoothstep(.48,.82,noise2(q*.256))*.51,0.,.9);
    vec3 mulch=mix(rich*vec3(.97,.96,.83),fall*.94,autumnLeaves);
    mulch=mix(mulch,fresh*vec3(.79,.74,.66),dry*(.16+.38*cover));
    c=mix(mulch,green*vec3(.87,.968,.86),mossFactor*(.96-.61*dry));
    float hollow=1.-smoothstep(.19,.8,ao);
    c=mix(c,mix(fresh*.79,fall*.88,.36+.64*autumnLeaves),hollow*.63);
    float leafBed=smoothstep(.33,.86,tint.r*.78+.32*noise2(q*3.48)+.17*fleck-.14);
    float leafLayer=leafBed*(.59+.32*autumn);
    c=mix(c,fall*vec3(1.11,.987,.87),leafLayer);

    // Let old leaves extend beyond the current-year deposit.
    float bank=smoothstep(.16,.76,.53*gust+.25*trough+.22*fleck+.18*autumn);
    float broadBed=(.55+.45*bank)*.54*oak;
    vec3 oldLeaves=mix(fall*vec3(1.17,.92,.72),rich*vec3(1.09,.92,.78),.39-.3*bank);
    c=mix(c,oldLeaves,broadBed);
    leafLayer=mix(leafLayer,1.,broadBed);
    c=mix(c,mix(green*vec3(1.21,1.08,.89),rich*vec3(1.19,1.11,.78),.32+.36*bank),birch*.65);

    // Damp moss islands interrupt the mat. At their fringes, individual
    // needles and the tips of the moss break through the neighbouring layer.
    float scatter=.79*(drift-.5)+.26*(fresh.r-green.g-.16);
    float settled=smoothstep(.105,.74,cover+scatter-tint.r*(.075+.13*autumn));
    // Older pockets have lost the loose top layer. Expose pieces of bark,
    // small sticks and dark humus in the gaps rather than tinting the mat.
    float clods=noise2(q*vec2(2.84,4.63)+vec2(trough,-gust)*.87);
    float creases=.37*clods+.28*trough+.19*grain+.16*fleck;
    float depth=creases+.27*(fresh.g-fall.g-.13)+.18*(fresh.r-rich.r-.09);
    float aged=1.-smoothstep(.31,.635,depth);
    vec3 chestnut=mix(vec3(.705,.615,.512),vec3(.832,.744,.622),pine);
    vec3 duff=max(vec3(.045),fresh*1.16-vec3(.102,.083,.061))*chestnut;
    vec3 oldLayer=mix(rich*vec3(.707,.676,.611),fall*vec3(.76,.732,.704),.36+.47*grain);
    float wornThrough=(.065+.67*aged)*(.98-.19*pine);
    duff=mix(duff,oldLayer,wornThrough);
    duff*=.708+.29*drift+.08*dry+.13*grain+.069*fleck;

    // Unbias the scanned tangent normals. The relief of the older floor
    // remains underneath the needles, even on the unlit side of a trunk.
    vec2 fineN=textureGrad(needlesN,firUV,fx,fy).xy*2.-1.1;
    vec2 longN=vec2(0.);
    if(pine>0.)longN=textureGrad(needlesN,pineUV,px,py).xy*2.-1.1;
    vec2 baseN=texture2D(groundN,bedUV).xy*2.-1.;
    vec2 duffN=mix(fineN*turn,longN,pine)*(1.08-.55*wornThrough)+baseN*(.26+.63*wornThrough);
    float relief=dot(duffN,vec2(-.49,.77));
    duff*=clamp(1.015+.236*relief-.108*length(duffN),.79,1.1);
    // The local water balance changes over metres, while the top layer
    // of moss breaks into small irregular lobes at the scale of a hand.
    float basin=noise2(q*.291+vec2(-q.y,q.x)*.073);
    float water=tex.y+.124*(basin-.5)+.086*(gust-.5)+.052*(trough-.5);
    float denseDry=smoothstep(.335,.756,standDensity)*(1.-smoothstep(.22,.476,water))*(1.-.66*pine);
    float damp=smoothstep(.465,.72,water+.094*(standDensity-.45)-.035*pine);
    vec2 flow=q+vec2(trough-.5,clods-.5)*.24;
    float hills=noise2(flow*1.16+vec2(6.7,-3.1));
    float lobes=noise2(turn*flow*3.13+vec2(-2.2,9.3));
    float sponge=.38*hills+.23*lobes+.19*gust+.12*grain+.08*clods;
    float level=sponge+.023+.16*(tex.y-.41)-.068*pine-.096*hollow;
    float crest=smoothstep(.243,.711,level);
    float border=level+.21*(green.g-.295)+.12*(fleck-.5)+.086*(rich.g-fresh.g);
    float velvet=smoothstep(.335,.518,border);

    // World-space slope of the soft cushions. The ragged border influences
    // colour only. Keep all screen derivatives out of non-uniform branches.
    vec2 u=dFdx(q),v=dFdy(q);
    float jac=u.x*v.y-u.y*v.x;
    vec2 ramp=vec2(dFdx(crest),dFdy(crest));
    vec2 slope=vec2(ramp.x*v.y-ramp.y*u.y,ramp.y*u.x-ramp.x*v.x);
    slope*=.081*sign(jac)/max(1.0e-10,abs(jac));
    slope*=inversesqrt(1.+6.*dot(slope,slope));
    vec2 streak=vec2(trough,gust)*.022;
    vec2 sx=dFdx(streak),sy=dFdy(streak);
    vec2 ux=vec2(u.x,-u.y),uy=vec2(v.x,-v.y);
    float bed=settled,bedMoss=0.;
    if(settled>.001){
      // Beyond the mushroom shadows, fade out the second needle layer and
      // its fine relief. Keep the same world-space scan under the transition.
      float detail=steady?1.-smoothstep(6.5,9.,distance(q,cameraPosition.xz)):1.;
      // A varying UV scale would stretch distant materials into stripes
      // between species. Crossfade two stationary, metric fields instead.
      float fusion=smoothstep(.35,.66,.58*trough+.42*grain);
      vec4 mat=vec4(0.);
      vec2 rake=vec2(0.);
      if(pine<.999){
        mat=crossedFibres(soil*.911+streak,(ux*.911+sx)*.74,(uy*.911+sy)*.74,turn,fusion,detail,rake);
      }
      if(pine>.001){
        vec2 pineRake;
        vec4 longMat=crossedFibres(soil*.476+streak,(ux*.476+sx)*.74,(uy*.476+sy)*.74,turn,fusion,detail,pineRake);
        float k=clamp(pine+(longMat.a-mat.a)*pine*(1.-pine),0.,1.);
        mat=mix(mat,longMat,k);
        rake=mix(rake,pineRake,k);
      }
      vec3 fibres=mat.rgb*vec3(1.096,1.115,1.223);
      fibres-=.43*max(vec3(0.),fibres-vec3(.53,.381,.264));
      float tips=smoothstep(.11,.76,mat.a);
      vec2 matN=rake*1.35+.32*baseN+.19*duffN;
      float ridge=.83+.24*gust+.124*grain+.16*(fleck-.5);
      float edgeMoss=clamp(.19*green.g+.28*gust+.31*trough+.24*grain+.17*tex.y+.065*fleck,0.,1.);

      // The mixed floor (C) gives way to deep, dry needles (A) beneath
      // close-set evergreens. Loose golden tips cross the edge of the moss.
      float tuft=smoothstep(.535,.740,edgeMoss-.048*hollow+.078*(rich.r-.29));
      float freshPatch=smoothstep(.28,.65,.34*trough+.35*grain+.21*fleck+.1*clods);
      vec3 lower=mix(fall*vec3(.88,.81,.71),duff,.53);
      vec3 mixed=mix(lower,fibres*vec3(1.04,1.056,.996),max(.41+.51*freshPatch,tips))*ridge;
      mixed=mix(mixed,green*vec3(.825,.88,.79),tuft*(1.-.75*tips));
      float dryTuft=smoothstep(.705,.824,edgeMoss-.094*hollow);
      vec3 loose=mix(fibres*vec3(1.12,1.084,1.07),fresh*vec3(.86,.74,.62),.135)*ridge;
      loose=mix(loose,green*.84,dryTuft*(1.-tips*.58));
      vec3 carpet=mix(mixed,loose,denseDry);
      vec2 carpetN=mix(matN,baseN,.61*tuft*(1.-denseDry));

      // On the wetter floor (D) moss grows over settled bark. Cross at
      // different heights so intact top needles stay legible in a transition.
      float top=smoothstep(.17,.79,tips)*(.34+.56*(1.-crest));
      float cap=velvet*(1.-top);
      float flakes=smoothstep(.44,.77,.53*aged+.29*fleck+.18*trough);
      vec3 gold=mix(fibres*vec3(.982,.944,.873),oldLayer,.29*flakes*(1.-tips));
      gold=mix(gold,duff,.09+.09*aged);
      vec3 pile=green*mix(vec3(.633,.849,.902),vec3(.82,1.028,.813),crest);
      pile+=vec3(.018,.021,.036)+green.g*vec3(.0,.014,.052);
      pile*=(.83+.18*crest+.11*lobes)*clamp(.984+dot(slope,vec2(-.35,.61)),.81,1.12);
      vec3 cushions=mix(gold,pile,cap)*(1.-.112*(1.-abs(2.*velvet-1.))*(1.-tips));
      vec2 cushionN=mix(duffN,vec2(-slope.x,slope.y)+.39*baseN+.16*fineN,cap);
      float blend=clamp(damp+damp*(1.-damp)*(.64*(velvet-.5)-.38*tips),0.,1.);
      bedMoss=mix(mix(tuft*(1.-.75*tips),dryTuft*(1.-tips*.58),denseDry),cap,blend);
      duff=mix(carpet,cushions,blend);
      duffN=mix(carpetN,cushionN,blend);
      bed*=1.-blend*(.035+.052*tint.r);
    }
    c=mix(c,duff,bed);
    // Blend short turf and dry straw into the woodland before applying the trail.
    c*=mix(vec3(1.),vec3(.85,.96,1.07),dell);
    float straw=smoothstep(.25,.78,.42*gust+.39*trough+.19*grain+.36*(.49-tex.y)+.24*autumn);
    vec3 stubble=mix(rich*.83,green.g*vec3(.65,.92,.35),.63+.27*grain);
    stubble=mix(stubble,fresh*vec3(.86,.95,.62),.56*straw);
    c=mix(c,stubble*(.62+.31*trough+.17*fleck),meadow);
    leafLayer*=1.-meadow;
    autumnLeaves*=1.-meadow;
    vec2 road=soil*.585+vec2(.009,-.017)*noise2(q*1.48);
    // Keep implicit gradients for both trail maps, even at the verge.
    // Only the gravel atlas uses the explicit soil gradients from above.
    vec3 dirt=texture2D(trail,road).rgb;
    vec2 trailNormal=texture2D(trailN,road).xy*2.-1.;
    float silt=tread.y+.23*(grain-.5)+.19*(clods-.5)+.17*(fleck-.5);
    float mud=path*smoothstep(.26,.76,silt);
    float swept=smoothstep(.26,.64,.48*clods+.32*gust+.2*fleck);
    vec3 scraps=mix(fall*vec3(1.08,.94,.79),duff,bed*.85);
    vec2 bump=mix(baseN,duffN,.1+.11*dry+.79*bed);
    if(path>0.){
      float scuff=smoothstep(.29,.7,.49*trough+.31*grain+.2*clods);
      dirt=mix(dirt*vec3(1.71,1.56,1.39),rich*vec3(1.06,.96,.85),.16+.31*shoulder);
      vec3 gravel=textureGrad(surface,fract(soil*.62)*.484+vec2(.508,.008),ux*.30008,uy*.30008).rgb;
      float stones=(.14+.52*scuff+.12*grain)*(1.-.59*shoulder);
      dirt=mix(dirt,gravel*vec3(1.05,1.,.96),stones);
      dirt*=.93+.18*grain-.15*shoulder;
      vec3 loam=mix(dirt*vec3(.71,.63,.54),rich*vec3(.91,.78,.69),.42);
      loam*=.82+.24*fleck+.13*grain;
      dirt=mix(dirt,loam,mud);
      dirt=mix(dirt,scraps,shoulder*(.22+.6*swept));
      bump=mix(bump,trailNormal,path*.89);
    }
    // Scraps extend beyond the worn core, even where path is already zero.
    c=mix(c,scraps,shoulder*(1.-smoothstep(.52,.86,edge))*swept*(.42+.26*autumn));
    // Compute both finishes from the same soil. Do not warm the needles twice.
    vec3 august=c;
    if(forestMonth==8.||forestMonth==9.){
      float dryTufts=(1.-smoothstep(.35,.8,water))*(.49+.51*trough);
      august*=mix(vec3(1.),vec3(1.32,1.04,.78),dryTufts);
      august=mix(august,fresh*vec3(1.14,1.05,.92),.26*dryTufts);
      if(forestMonth==8.)c=august;
    }else if(summer()){
      vec3 colour=forestMonth==6.?vec3(1.02,1.16,.96):vec3(.88,1.02,.89);
      c*=mix(vec3(1.),colour,smoothstep(-.02,.14,c.g-c.r));
    }
    if(forestMonth>=9.){
      float coverSeason=smoothstep(.05,.71,tint.r+.48*drift+.25*trough-.32*cover-.16);
      vec3 litterHue=mix(vec3(.91,.67,.48),vec3(1.43,.93,.53),smoothstep(.23,.71,drift+.22*(gust-.5)));
      vec3 blanket=fall*litterHue*(.72+.28*trough);
      c=mix(c,blanket,coverSeason*(forestMonth==11.?.76:.58));
      // Keep the brown of exposed needles under the warmer leaf litter.
      float needleBed=bed*(1.-bedMoss);
      vec3 colour=forestMonth==11.?vec3(1.005,.954,.84):vec3(1.08,.94,.825);
      c*=mix(vec3(1.),colour,(.42+.58*coverSeason)*(1.-.75*needleBed));
      if(forestMonth==9.)c=mix(august,c,.53);
    }
    c=mix(c,dirt,path);
    float cushion=reliefBed.x;
    float scoured=reliefBed.y;
    float caught=reliefBed.z;
    vec3 velvetTop=green*vec3(.85,1.005,.84)*(.87+.16*grain+.15*fleck);
    c=mix(c,velvetTop,cushion*(.69+.19*fleck));
    c=mix(c,fall*vec3(.81,.71,.65),scoured*(.39+.31*tint.r));
    c=mix(c,fresh*vec3(.81,.69,.56),caught*.69);
    c*=1.+.092*cushion-.22*scoured-.31*reliefBed.w;
    ao*=1.-.33*reliefBed.w-.21*scoured;
    #ifdef FLOOR_CONTACT
      vec2 local=q-seamCentre;
      float contact=texture2D(seams,local/8.+.5).r*(1.-smoothstep(2.2,3.1,distance(q,cameraPosition.xz)));
      float soft=contact*smoothstep(.33,.69,tex.y)*smoothstep(.29,.64,noise2(q*11.));
      c=mix(c,green*vec3(.78,.89,.73),soft*.64);
      c*=1.-contact*vec3(.32,.33,.34);
    #endif
    bump*=1.-mud*(.48+.38*smoothstep(.58,.93,silt));
    norm=normalize(norm+vec3(bump.x,0.,-bump.y)*1.31);
    float sun=sunAt(wp,normalize(N));
    #ifdef ROOT_CONTACTS
      sun=fruitSun(wp,sun);
    #endif
    ${groundRain}
    #ifdef ROOT_CONTACTS
      // Apply after the soil blend and lighting. Keep a tight contact at the
      // stem and let the off-centre penumbra disappear on bright ground.
      vec2 toEye=q-cameraPosition.xz;
      if(dot(toEye,toEye)<36.)for(int i=0;i<rootCount;i++){
        vec4 root=roots[i];
        vec2 delta=(q-root.xy)/root.z;
        if(dot(delta,delta)>.09)continue;
        float edge=max(0.,length(delta)-.72*root.w)/(.008+.41*root.w);
        vec2 offset=delta+vec2(.009,-.007);
        float lum=dot(c,vec3(.2126,.7152,.0722));
        float veil=exp(-dot(offset,offset)/.008)*(1.-smoothstep(.15,.55,lum));
        c*=1.-.235*exp(-edge*edge)-.062*veil;
      }
    #endif
  #endif
  #ifdef GRAVEL
    vec2 stone=vec2(q.x,-q.y)*4.3;
    vec2 grit=texture2D(groundN,stone).xy*2.-1.;
    vec3 vein=texture2D(ground,stone).rgb;
    float grain=noise2(q*173.);
    norm=normalize(norm+vec3(grit.x,0.,-grit.y)*.87);
    vec3 chip=tint*(.61+.28*grain+vein*.71);
    c=lambert(chip,norm,sunAt(wp,norm),sqrt(shadePair.g),.08);
  #endif
  #ifdef WOOD
    c=treeColour(norm,ao);
  #endif
  float coverage=1.;
  #if defined(LEAF) || defined(TIPS)
    c=leafColour(norm,ao,coverage);
  #endif
  gl_FragColor=vec4(pow(max(vec3(.0),exposed(c,wp)),vec3(2.2)),coverage);
  #include <colorspace_fragment>
}`
// Tree materials are shared by many stands and by the snapshot camera.
// Reset both controls for every ordinary draw that follows a transition.
function treeUniforms(renderer,scene,camera,geometry,object){
  const {standFade,sprigBlend}=this.uniforms
  const fade=object.userData.standView?.fade||0
  if(standFade.value!==fade){
    standFade.value=fade
    this.uniformsNeedUpdate=true
  }
  if(sprigBlend){
    const detail=geometry.userData.sprigDetail
    const blend=detail?.blend||0
    const first=blend?geometry.index.getX(detail.near+detail.middle):0
    if(sprigBlend.value.x!==blend||sprigBlend.value.y!==first){
      sprigBlend.value.set(blend,first)
      this.uniformsNeedUpdate=true
    }
  }
}
export function shader(label,uniforms,leaves,mask){
  const flags={[label]:1}
  const mat=new T.ShaderMaterial({defines:flags,uniforms:{...uniforms,leaves:{value:leaves},opacityMap:{value:mask}},side:T.DoubleSide,vertexShader:vert,fragmentShader:frag})
  if(label==='WOOD'||label==='TIPS'||label==='LEAF'){
    mat.uniforms.standFade={value:0}
    if(label==='TIPS')mat.uniforms.sprigBlend={value:new T.Vector2()}
    mat.onBeforeRender=treeUniforms
  }
  if(label==='GROUND')mat.defaultAttributeValues.wear=[0,0] // Flat material samples in the model atlas
  if(label!=='GROUND'){
    mat.userData.sunCaster=label==='LEAF'?'CROWN':label==='TIPS'?'SPRIG':'SOLID'
    mat.userData.shadowMask=mask||leaves
  }
  return mat
}
export function sky(scene,uniforms){
  const mat=new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,vertexShader:`
    varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
    fragmentShader:`
      uniform vec3 sunVector;
      uniform float forestMonth;
      varying vec3 v;
      uniform sampler2D noiseMap;
      float vapour(vec2 p){
        vec2 f=fract(p);
        return texture2D(noiseMap,(floor(p)+.5+f*f*(3.-2.*f))/256.).r;
      }
      void main(){
        vec3 ray=normalize(v);
        float s=max(0.,dot(sunVector,ray));
        float summerSky=forestMonth==9.?.5:float(forestMonth>=6.&&forestMonth<=8.);
        vec3 zenith=forestMonth==11.?vec3(.546,.691,.813):vec3(.49,.687,.838);
        vec3 col=mix(vec3(.815,.851,.865),zenith,smoothstep(.07,.99,ray.y));
        vec2 q=ray.xz/max(.13,ray.y+.09)*vec2(3.7,5.8)+vec2(19.,33.);
        float cloud=.56*vapour(q)+.26*vapour(q*2.7)+.13*vapour(q*5.2)+.05*vapour(q*11.4);
        col=mix(col,vec3(.934,.951,.953),smoothstep(.48,.78,cloud)*.68);
        vec3 sunlight=forestMonth==11.?vec3(.977,.895,.743):vec3(.966,.878,.70);
        col=mix(col,sunlight,mix(pow(s,7.),pow(s,8.)*.79,summerSky));
        vec3 horizon=mix(vec3(.255,.355,.39),vec3(.56,.546,.458),pow(s,4.));
        col=mix(horizon,col,smoothstep(.04,.27,ray.y));
        col+=vec3(1.,.78,.44)*(pow(s,140.)*mix(.53,.30,summerSky)+pow(s,1800.)*mix(4.,3.1,summerSky));
        gl_FragColor=vec4(pow(col,vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`})
  const m=new T.Mesh(new T.SphereGeometry(86,24,16),mat);m.frustumCulled=false;scene.add(m)
}
