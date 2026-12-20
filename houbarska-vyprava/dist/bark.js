import {rainReflection} from './rain.js'

// The fourth channel of each relief map carries the measured height.
// Use explicit gradients for filtered samples inside species-dependent paths.
// Fade out the shallow view offset before it can sparkle on distant twigs.
export const woodLighting=`
${rainReflection}
uniform sampler2D finebark,finebarkN,ridged,ridgedN,flakes,flakesN,firskin,firskinN;
const vec3 luma=vec3(.269,.616,.115);
vec3 skin(sampler2D colour,sampler2D relief,vec2 uv,vec2 gx,vec2 gy,
          vec2 offset,float centre,out vec2 bump){
  float h=textureGrad(relief,uv,gx,gy).a-centre;
  vec2 q=uv+offset*h;
  vec4 n=textureGrad(relief,q,gx,gy);
  bump=2.*n.xy-1.;
  float groove=1.-smoothstep(-.156,.027,n.a-centre);
  return textureGrad(colour,q,gx,gy).rgb*(1.-.19*groove);
}

// Fine splits in the sunken face of a snapped twig. The growth rings
// are distorted and fade out when the whole break spans only a few pixels.
vec3 weatheredWood(vec2 uv,float seed){
  vec2 p=uv-.5+vec2(.042,-.028)*sin(11.*seed);
  float dust=noise2(uv*35.+seed);
  float weather=clamp(.5+(seed-4.1)*5.8,0.,1.);
  float r=length(p*vec2(.94,1.08))+.024*(noise2(uv*6.)-.5)+.011*dust;
  float a=atan(p.y,p.x+.00001)+seed*18.;
  float fade=1.-smoothstep(.017,.059,length(fwidth(uv)));
  float rays=abs(sin(a*2.+.76*sin(a*3.)+.064*dust));
  float split=(1.-smoothstep(.014,.089,rays))*smoothstep(.1,.31,r);
  float ring=sin(101.*r+2.*sin(18.*r));
  vec3 core=mix(vec3(.248,.166,.111),vec3(.604,.468,.321),weather);
  core=mix(core,vec3(dot(core,luma)),.12+.39*noise2(uv*8.+seed));
  return core*(.71+.30*smoothstep(.04,.31,r))*(1.-.55*smoothstep(.34,.498,r))
             *(1.+fade*(.085*ring-.65*split+.42*(dust-.5)));
}

#ifdef WAYMARKS
// Project each brush stroke into the bark before lighting. The actual
// furrows, lichen and sun flecks continue through the aged pigment.
uniform vec4 marks[WAYMARKS];
vec3 trailPaint(vec3 bark,vec4 mark,float scale,vec2 bump){
  vec3 d=wp-mark.xyz;
  vec2 aim=vec2(sin(mark.w),cos(mark.w));
  vec2 p=vec2(dot(d.xz,vec2(aim.y,-aim.x)),d.y)/.177;
  float aa=clamp(length(fwidth(p))*.38,.004,.085);
  if(abs(p.y)>.62||abs(p.x)>.62||dot(d.xz,d.xz)>.36||dot(aim,d.xz)<.035)return bark;
  vec2 seed=mark.xz*17.;
  float flake=noise2(p*vec2(47.,26.)+seed);
  float tooth=.48*noise2(p*vec2(19.,9.)+seed)+.32*flake+.20*scale;
  vec2 brush=p+.023*(vec2(noise2(seed+p*6.),noise2(seed+p*9.))-.5);
  brush.y+=.023*p.x;
  float stripe=clamp(floor(brush.y/.346+.5),-1.,1.);
  vec2 edge=abs(brush-vec2(.008*stripe,.346*stripe))-vec2(.49,.144);
  float rim=max(edge.x,edge.y)+.041*(tooth-.5)+.011*(flake-.5);
  float cover=1.-smoothstep(-aa,aa,rim);
  float crack=abs(fract(p.x*(2.3+.8*fract(seed.y))+seed.x+.18*noise2(p*vec2(7.,4.)+seed)+.08*flake)-.5);
  float split=(1.-smoothstep(.005,.036,crack))*(.48+.52*smoothstep(.15,.55,length(bump)));
  float pits=smoothstep(.62,.85,tooth+.084*length(bump)+.06*smoothstep(-.075,.0,rim));
  float wear=max(pits,.94*split)* (1.-smoothstep(.016,.09,aa));
  float grain=clamp(.65+.83*dot(bark,luma)+.2*(scale-.5),.64,1.08);
  vec3 pigment=mix(vec3(.865,.235,.16),vec3(.964,.934,.837),abs(stripe));
  return mix(bark,pigment*grain,cover*(.94-.85*wear));
}
#endif

vec3 treeColour(vec3 norm,float ao){
  float birch=step(1.5,tint.r),beech=step(1.07,tint.g);
  float broad=step(.97,tint.b)*step(tint.g,1.04)*(1.-birch);
  float scots=step(1.064,tint.r)*(1.-birch)*(1.-beech)*(1.-broad);
  float limb=1.-step(.01,foot.x);
  float rootTurn=foot.w*(1.-limb),dry=foot.w*limb;
  float age=1.-smoothstep(.06,.98,foot.z);
  vec2 uv=tex;
  // Parallel with the grain along the bole, then along a branch or root.
  vec3 dpX=dFdx(wp),dpY=dFdy(wp);
  vec2 ds=dFdx(uv),dt=dFdy(uv);
  float sense=sign(ds.x*dt.y-ds.y*dt.x);
  vec3 tx=(dpX*dt.y-dpY*ds.y)*sense,ty=(dpY*ds.x-dpX*dt.x)*sense;
  tx*=inversesqrt(max(dot(tx,tx),1e-20));
  ty*=inversesqrt(max(dot(ty,ty),1e-20));
  vec3 eye=cameraPosition-wp;
  float close=1.-smoothstep(1.2,5.7,length(eye));
  eye=normalize(eye);
  float ndv=max(.0,dot(eye,norm));
  vec2 offset=vec2(dot(tx,eye),dot(ty,eye))*close*(1.-.77*limb)*(1.-.72*rootTurn)
              *smoothstep(.04,.45,ndv)/max(.29,ndv);
  vec2 grain=vec2(dot(wp,vec3(.87,.41,-.44)),dot(wp,vec3(.27,1.02,.76)));
  vec2 sideGrain=vec2(dot(wp,vec3(-.84,.18,.47)),dot(wp,vec3(-.44,.39,-.87)));
  vec2 bend=vec2(noise2(grain*4.1),noise2(grain.yx*6.3+2.7))-.5;
  float ragged=noise2(grain*3.1+bend)*.49+noise2(sideGrain*10.4+bend)*.34+noise2(grain*23.9)*.17;
  float scale=noise2(grain*43.)*.51+noise2(sideGrain*86.)*.31+noise2(grain*171.)*.18;
  // An integral number of repeats wraps the trunk. World-space drift breaks
  // up vertical repetition without ever separating the two sides of the seam.
  vec2 raw=uv*vec2(1.,1.43+.64*beech-.29*scots)+vec2(.0,tint.r*22.38)
           +.016*bend+.085*(vec2(noise2(grain*.63),noise2(sideGrain*.71))-.5);
  vec2 gx=dFdx(raw),gy=dFdy(raw),bump;
  vec3 c;
  if(tint.r>3.75){
    return lambert(weatheredWood(tex,tint.r),norm,sunAt(wp,norm),.81,.02);
  }else if(beech>.5){
    vec3 smoothWood=skin(finebark,finebarkN,raw,gx,gy,offset*.003,.524,bump);
    c=mix(smoothWood,dot(smoothWood,luma)*vec3(1.,1.01,.998),.87)*1.12+vec3(.064,.07,.081);
    bump*=.59;
  }else if(broad>.5||birch>.5){
    vec3 furrows=skin(ridged,ridgedN,raw,gx,gy,offset*.012,.619,bump);
    c=mix(furrows,vec3(dot(furrows,luma)),.55)*vec3(.88,.897,.951);
    bump*=1.24;
    if(birch>.5){
      vec2 bUV=raw+vec2(.24,.23),tile=fract(bUV);
      vec3 silver=textureGrad(surface,tile*.483+vec2(.5085),gx*.483,gy*.483).rgb;
      vec3 alt=textureGrad(surface,fract(bUV+vec2(.39,.47))*.483+vec2(.5085),gx*.483,gy*.483).rgb;
      float edge=min(min(tile.x,1.-tile.x),min(tile.y,1.-tile.y));
      silver=mix(alt,silver,smoothstep(.002,.063,edge));
      float jacket=smoothstep(.09,.48,foot.z+.71*(ragged-.48)+.22*(scale-.5));
      c=mix(c*vec3(.72,.74,.77),silver*vec3(1.18,1.15,1.11),jacket);
      float twig=limb*(1.-smoothstep(.0,.84,foot.z))*(1.-dry);
      c=mix(c,vec3(.249,.172,.12)*(.76+.52*ragged),twig);
      bump*=1.-max(.79*jacket,.67*twig);
    }
  }else if(scots>.5){
    vec3 copper=skin(flakes,flakesN,raw,gx,gy,offset*.009,.703,bump);
    vec3 plate=textureGrad(bark,raw,gx,gy).rgb;
    float heel=smoothstep(.0,.82,age+.33*(ragged-.45));
    c=mix(copper*vec3(1.08,1.025,.875),mix(plate,vec3(dot(plate,luma)),.57)*.88,heel);
    bump=mix(bump,textureGrad(barkN,raw,gx,gy).rg*2.-1.,heel)*1.16;
  }else{
    vec3 flakesFir=skin(firskin,firskinN,raw,gx,gy,offset*.007,.417,bump);
    c=flakesFir*vec3(1.51,1.452,1.41);
    bump*=1.12;
  }
  norm=normalize(norm+(tx*bump.x+ty*bump.y)*(1.-.32*limb-.77*rootTurn));
  c*=tint-vec3(birch*2.,0.,0.);
  c*=.879+.24*ragged;
  // A birch twig loses its papery surface as it dries. Bark on the other
  // snags weathers to grey brown in irregular patches near the break.
  float peeled=smoothstep(.15,.83,ragged+.14*(scale-.5));
  vec3 fibres=mix(vec3(.228,.177,.142),vec3(.513,.424,.328),peeled);
  c=mix(c,fibres,dry*mix(.18+.21*peeled,.82,birch));
  c*=1.+dry*(.16*(scale-.5)+.09*(noise2(grain*185.)-.5));
  // Scattered lichens move across the surface at a different scale.
  vec3 lichen=texture2D(oak,grain*vec2(1.34,.67)+bend*.02).rgb;
  float crust=smoothstep(.57,.759,ragged*.57+scale*.23+lichen.g*.20);
  c=mix(c,lichen*vec3(1.01,1.12,1.07)+vec3(.073,.092,.072),crust*(.51+.24*beech));
  vec3 triplanar=N*N;
  triplanar*=triplanar;
  triplanar/=max(dot(triplanar,vec3(1.)),.00001);
  if(rootTurn>.001){
    // Sample both root maps only at the foot. Explicit gradients keep
    // their mip levels matched where the trunk meets the root.
    vec3 mineral=wp*1.126,gx3=dpX*1.126,gy3=dpY*1.126;
    vec3 baseWood=textureGrad(bark,mineral.zy,gx3.zy,gy3.zy).rgb*triplanar.x
                 +textureGrad(bark,mineral.xz,gx3.xz,gy3.xz).rgb*triplanar.y
                 +textureGrad(bark,mineral.xy,gx3.xy,gy3.xy).rgb*triplanar.z;
    c=mix(c,c*.26+baseWood*mix(vec3(.771,.707,.65),vec3(.737,.78,.797),beech),rootTurn);
    vec2 sideX=textureGrad(barkN,mineral.zy,gx3.zy,gy3.zy).xy*2.-1.;
    vec2 topY=textureGrad(barkN,mineral.xz,gx3.xz,gy3.xz).xy*2.-1.;
    vec2 sideZ=textureGrad(barkN,mineral.xy,gx3.xy,gy3.xy).xy*2.-1.;
    vec3 perturb=vec3(0.,sideX.yx)*triplanar.x+vec3(topY.x,0.,topY.y)*triplanar.y+vec3(sideZ,0.)*triplanar.z;
    norm=normalize(norm+rootTurn*(perturb-norm*dot(norm,perturb))*.96);
  }
  float damp=foot.y;
  float abrasion=smoothstep(.58,.8,norm.y)*rootTurn*(1.-damp*.65);
  c=mix(c,vec3(.475,.389,.286)*(.53+.81*ragged),abrasion*.43);
  float wisp=noise2(sideGrain*12.+.21*scale);
  float mossy=0.;
  c=mix(c,c*vec3(.74,.805,.57),damp*.65);
  if(damp>.085){
    vec3 patchPos=wp*1.43,gx3=dpX*1.43,gy3=dpY*1.43;
    vec3 mossColor=textureGrad(moss,patchPos.zy,gx3.zy,gy3.zy).rgb*triplanar.x
                  +textureGrad(moss,patchPos.xz,gx3.xz,gy3.xz).rgb*triplanar.y
                  +textureGrad(moss,patchPos.xy,gx3.xy,gy3.xy).rgb*triplanar.z;
    float fleck=.47*ragged+.21*scale+.23*wisp+.09*mossColor.g;
    mossy=smoothstep(.607,.954,damp*.56+fleck*.81+.079*norm.y)*smoothstep(.085,.37,damp);
    vec3 cushion=(mossColor*vec3(.94,1.01,.82)+vec3(.072,.086,.029))*(.77+.39*scale+.14*wisp);
    c=mix(c,cushion,mossy*.95);
  }
  float dust=smoothstep(.674,.799,ragged*.28+scale*.47+wisp*.25);
  c=mix(c,vec3(.674,.704,.615),dust*(.24+.32*beech)*(1.-birch)*age);
  norm=normalize(mix(norm,normalize(N),mossy*.66));
  #ifndef MODEL_STUDIO
    // The root and stem vertices already carry local humidity, exposure
    // and height falloff. Runoff follows the grain, across the UV seam.
    float runoff=noise2(wp.xz*9.+vec2(.73,-.51)*wp.y+bend*.39);
    float channels=.58*runoff+.24*wisp+.18*ragged;
    float wet=smoothstep(.19,.62,damp+.46*(channels-.5))*(1.-limb);
    float footSoak=smoothstep(.39,.89,damp+.36*(channels-.5))*(1.-limb);
    float film=wet*smoothstep(.23,.71,channels+.17*footSoak);
    film*=(1.-.94*mossy)*(1.-.74*crust)*(1.-.65*dust);
    float roughness=mix(.83,.42-.09*beech,film);
    c*=1.-(wet*(.15+.09*runoff)+.22*footSoak)*(1.-.66*mossy)*vec3(1.05,1.,.92);
  #endif
  #ifdef WAYMARKS
    for(int i=0;i<WAYMARKS;i++)c=trailPaint(c,marks[i],scale,bump);
  #endif
  float occlusion=max(limb,foot.x)*mix(1.,.77+.23*sqrt(ao),age);
  float sun=sunAt(wp,normalize(N));
  c=lambert(c,norm,sun,occlusion,.04);
  c*=.93+.14*norm.y+.105*(scale-.5);
  #ifndef MODEL_STUDIO
    vec3 smoothBark=normalize(mix(norm,normalize(N),.29*film));
    c+=film*rainReflection(smoothBark,eye,roughness,sun,occlusion);
    float flank=smoothstep(.04,.31,ndv)*(1.-.76*ndv);
    c+=film*flank*occlusion*vec3(.037,.045,.054);
  #endif
  return c;
}
`
