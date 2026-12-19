// One texel per vertex. Keep the whole picking area and the moss tips
// at full height, then blend back into the original forest floor.
export const resolution=36, span=7, fullRadius=2, fadeRadius=2.67
export const soilSampling=`
uniform sampler2D soilMap;
uniform vec2 soilEye;
const float cellsPerMetre=${resolution}.;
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
  float fade=soilFade(q);
  if(fade==0.)return 0.;
  vec2 p=q*cellsPerMetre,i=floor(p),f=p-i;
  float corner=step(1.,f.x+f.y);
  vec2 w=mix(f,1.-f.yx,corner);
  return fade*dot(vec3(soilVertex(i+corner).r,soilVertex(i+vec2(1.,0.)).r,
    soilVertex(i+vec2(0.,1.)).r),vec3(1.-w.x-w.y,w));
}
`
