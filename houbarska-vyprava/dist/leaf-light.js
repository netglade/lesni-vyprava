// A stationary upper shadow map supplies large-scale occlusion. Its footprint
// is much coarser than a leaf, so use a filtered comparison and a short bias
// to let light through neighbouring leaves in the same tier.
export const leafLight=`
#if defined(LEAF) || defined(TIPS)
#ifdef SEPTEMBER
varying vec3 fallTint;
#endif
#ifdef TIPS
uniform sampler2D firskin,firskinN;
#endif
uniform sampler2D crownDepth;
float upperLight(vec3 p){
  vec3 coord=(crownMatrix*vec4(p,1.)).xyz*.5+.5;
  vec2 size=vec2(textureSize(crownDepth,0));
  vec2 st=coord.xy*size-.5;
  vec2 base=(floor(st)+.5)/size,f=fract(st);
  vec2 r=vec2(1./size.x,0.);
  vec4 depths=vec4(texture2D(crownDepth,base).r,texture2D(crownDepth,base+r.xy).r,
                  texture2D(crownDepth,base+r.yx).r,texture2D(crownDepth,base+r.xx).r);
  vec4 lit=smoothstep(vec4(-.0022),vec4(-.00027),depths-coord.z);
  float cover=mix(mix(lit.x,lit.y,f.x),mix(lit.z,lit.w,f.x),f.y);
  float edge=smoothstep(.454,.50,max(abs(coord.x-.5),abs(coord.y-.5)));
  return mix(cover,.34,edge);
}
// Keep the binary silhouette in depth (including the sight ray). The unused
// alpha of the opaque colour buffer tells the lens where coverage is marginal.
float cutoutCoverage(float alpha,float cut){
  if(alpha<cut)discard;
  #ifdef MODEL_STUDIO
    return 1.;
  #else
    return smoothstep(cut,cut+.38,alpha);
  #endif
}
vec3 leafColour(vec3 norm,float ao,out float coverage){
  coverage=1.;
  vec4 leaf=texture2D(leaves,tex);
  vec3 face=normalize(cross(dFdx(wp),dFdy(wp)));
  if(face.y<0.)face*=-1.;
  vec3 base;
  float deciduous=0.;
  float birch=0.;
  #ifdef LEAF
    vec2 cell=floor(tex*4.);
    float tile=cell.x+(3.-cell.y)*4.;
    deciduous=float(tile==1.||tile==3.||(tile>=4.&&tile<=9.)||tile>=13.);
    birch=float(tile==3.||tile==8.||tile==9.||tile==13.);
    vec2 size=vec2(textureSize(leaves,0));
    vec2 dx=dFdx(tex)*size,dy=dFdy(tex)*size;
    vec2 footprint=vec2(dot(dx,dx),dot(dy,dy));
    float lod=.5*log2(max(1.,max(min(footprint.x,footprint.y),max(footprint.x,footprint.y)*.0625)));
    float cut=mix(.36,.44,smoothstep(.0,3.8,lod)*deciduous);
    cut-=.108*birch*smoothstep(1.7,5.25,lod);
    // Thin petioles straddle the centre of each blade. A narrow, softer
    // cut there keeps them legible against bright sky without fattening leaves.
    if(tile==13.){
      vec2 local=fract(tex*vec2(12.,8.));
      float rib=(1.-smoothstep(.012,.065,abs(local.x-.5)))*(1.-smoothstep(.20,.29,local.y));
      cut=mix(cut,.075,rib);
    }
    cut-=.11*float(tile==12.);
    coverage=cutoutCoverage(leaf.a,cut);
    // The texture is premultiplied before mip generation, including fine twigs.
    base=leaf.rgb/max(.03,leaf.a);
    face=normalize(mix(face,dot(norm,face)<0.?-norm:norm,.69));
  #else
    // Centre of a sector is dark, outer needles filter the skylight.
    // Use radial shoot normals, so an entire fin cannot light up as a sheet.
    if(tex.x< -1.5){
      // A strip of the same bark scan as the trunk. Keep its relief and
      // colour independent of the green needles around it.
      vec2 uv=vec2(tex.x,tint.r*.9+1.23*tex.y);
      vec3 grain=texture2D(firskin,uv).rgb;
      vec2 bump=texture2D(firskinN,uv).xy*2.-1.;
      vec3 side=normalize(cross(norm,abs(norm.y)<.9?vec3(0,1,0):vec3(0,0,1)));
      face=normalize(norm+.53*(side*bump.x+cross(norm,side)*bump.y));
      vec3 twig=grain*vec3(1.38,1.26,1.12)+vec3(.068,.05,.035);
      twig*=.76+.24*smoothstep(.02,.128,tex.y);
      return lambert(twig,face,sunAt(wp,face),.63+.27*ao,.065);
    }else if(tex.x<0.){
      base=vec3(.39,.283,.176)*(.83+.19*tex.y);
      face=norm;
    }else{
      float outside=fract(tex.y*4.);
      float lod=log2(max(1.,length(fwidth(tex)*vec2(2048.,768.))));
      // Below a pixel per needle, preserve the coverage of the tuft
      // rather than eroding all of its outer shoots in the mip chain.
      float cut=.40-.127*smoothstep(2.6,6.45,lod);
      coverage=cutoutCoverage(leaf.a,cut);
      base=leaf.rgb/max(.03,leaf.a)*vec3(1.17,1.125,1.03);
      face=normalize(norm+vec3(.0,.13,.0));
      base*=.91+.25*outside;
    }
  #endif
  float luma=dot(base,vec3(.24,.62,.14));
  vec3 blade=mix(base,vec3(.85,1.,.79)*luma,.19);
  base=blade*tint;
  if(deciduous>.5){
    const vec3 august=vec3(1.2,1.02,.85);
    if(forestMonth>=9.){
      #ifndef SEPTEMBER
        vec3 fallTint=tint;
      #endif
      float age=smoothstep(.88,1.57,fallTint.r/max(.03,fallTint.g));
      float patchTone=noise2(wp.xz*.87+wp.y);
      float intensity=dot(fallTint,vec3(.32,.54,.14));
      float warmth=clamp(.19+.83*age+.19*birch+.22*(patchTone-.5),0.,1.);
      vec3 fall=mix(vec3(1.43,.67,.29),vec3(1.56,1.18,.34),birch);
      vec3 turning=mix(blade*fallTint,fall*luma*intensity,forestMonth==11.?.94:warmth);
      if(forestMonth==9.){
        // Early and late patches on one branch retain both endpoint palettes.
        float progress=.55+.47*(patchTone-.5)+.12*(age-.5);
        base=mix(base*august,turning,progress);
      }else base=turning;
      if(forestMonth==11.)base*=mix(vec3(.82,.83,.76),vec3(1.,1.02,.76),noise2(wp.xz*.78+wp.y*.056));
    }
    else if(summer()){
      base*=forestMonth==6.?vec3(1.21,1.16,.91):forestMonth==7.?vec3(.92,.98,.92):august;
    }
  }
  vec3 ray=normalize(wp-cameraPosition);
  float through=pow(max(0.,dot(ray,sunVector)),5.);
  float high=smoothstep(2.,14.,wp.y);
  float direct=upperLight(wp);
  float low=1.-smoothstep(.85,5.25,wp.y);
  if(low>.0)direct=mix(direct,sunAt(wp,face),low*.71);
  float nr=abs(dot(face,sunVector));
  float sky=.73+.21*abs(face.y)+.11*high;
  float variation=noise2(wp.xz*.78+wp.y*vec2(.636,.31));
  float diffuse=(.83+.28*variation)*sky*mix(1.,sqrt(ao),low);
  vec3 ambient=mix(vec3(.565,.662,.771),vec3(.696,.80,.935),high)*diffuse;
  float trans=mix(.12,.49,deciduous)+.10*birch;
  #ifdef TIPS
    // Fine needles transmit a little yellow light along the exposed ends.
    trans=.28;
    ambient+=vec3(.061,.069,.039)*(.61+variation);
  #endif
  // Sky bounce through the thin blades is visible even on the shaded side.
  ambient+=vec3(.073,.092,.032)*deciduous*(1.-.44*direct)*(.68+.59*variation);
  float lit=(direct*.89+.11*variation)*(.39+.61*sqrt(nr));
  vec3 warm=vec3(1.55,1.31,.84)*(.63+trans*(.52+1.06*through));
  #ifndef MODEL_STUDIO
    // Thin deciduous blades transmit more yellow-green light than needles.
    float back=through*max(0.,dot(ray,face)*dot(face,sunVector));
    warm+=vec3(.29,.39,.066)*back*deciduous;
    ambient+=vec3(.012,.029,.006)*(1.-high)*(1.-abs(face.y));
  #endif
  if(summer()||forestMonth==9.)warm*=1.-(forestMonth==9.?.21:.42)*birch*smoothstep(.36,.92,through);
  vec3 rim=vec3(.39,.46,.53)*pow(1.-abs(dot(ray,face)),3.)*luma*.18;
  return base*(ambient+lit*warm)+rim*(.36+.64*direct);
}
#endif
`
