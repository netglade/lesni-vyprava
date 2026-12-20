// Only the fine creases and litter move through the local texture.
export const resolution=36, span=7, fullRadius=2, fadeRadius=2.67
export const gridSize=720, mossScale=.072
// Sample the same triangle and diagonal as the forest floor mesh.
export const floorSampling=`
uniform highp sampler2D soilGrid;
float floorHeight(vec2 p){
  vec2 q=clamp(p*6.+360.,vec2(0.),vec2(719.999));
  ivec2 i=ivec2(floor(q));
  vec2 f=fract(q);
  bool upper=f.x+f.y>1.;
  float corner=texelFetch(soilGrid,i+ivec2(upper?1:0),0).r;
  vec2 sides=vec2(texelFetch(soilGrid,i+ivec2(1,0),0).r,texelFetch(soilGrid,i+ivec2(0,1),0).r);
  return corner+dot(sides-corner,upper?1.-f.yx:f);
}
`
export const soilSampling=`
uniform sampler2D mossGrid;
uniform sampler2D soilMap;
uniform vec2 soilEye;
const float cellsPerMetre=${resolution}.;
// Four corners per texel keep the permanent mound to one fetch even
// for the leaves and needles resting on the terrain's two triangles.
float mossHeight(vec2 q){
  vec2 p=q*6.,i=floor(p),f=p-i;
  ivec2 cell=clamp(ivec2(i)+ivec2(${gridSize/2}),ivec2(0),ivec2(${gridSize-1}));
  vec4 h=texelFetch(mossGrid,cell,0);
  bool upper=f.x+f.y>1.;
  float corner=upper?h.a:h.r;
  return ${mossScale}*(corner+dot(h.gb-corner,upper?1.-f.yx:f));
}
float soilFade(vec2 q){
  return 1.-smoothstep(${fullRadius.toFixed(2)},${fadeRadius},distance(q,soilEye));
}
vec4 soilVertex(vec2 index){
  vec4 v=texture2D(soilMap,(index+.5)/${resolution*span}.);
  return vec4((v.r*255.-80.)*.0005,v.gba);
}
// Use the same diagonal as the indexed terrain and the shadow receiver.
// Bilinear sampling can leave short needles suspended over a sharp fold.
float soilLift(vec2 q){
  float moss=mossHeight(q);
  #if defined(LOW_DETAIL) && LOW_DETAIL == 1
  return moss;
  #else
  float fade=soilFade(q);
  if(fade==0.)return moss;
  vec2 p=q*cellsPerMetre,i=floor(p),f=p-i;
  float corner=step(1.,f.x+f.y);
  vec2 w=mix(f,1.-f.yx,corner);
  return moss+fade*dot(vec3(soilVertex(i+corner).r,soilVertex(i+vec2(1.,0.)).r,
    soilVertex(i+vec2(0.,1.)).r),vec3(1.-w.x-w.y,w));
  #endif
}
`
