// The forest shaders work in display colour before the final linearisation.
// A broad sky reflection survives in shade. Only the small sun reflection
// sees direct light. Both move with the eye across the scanned relief.
export const rainReflection=`
vec3 rainReflection(vec3 n,vec3 eye,float roughness,float direct,float occlusion){
  float facing=clamp(dot(n,eye),0.,1.);
  float grazing=1.-facing;
  float fresnel=.24+.76*grazing*grazing*grazing;
  vec3 reflected=reflect(-eye,n);
  float sky=smoothstep(-.04,.55,reflected.y);
  float gloss=1.-roughness;
  // The brighter sky around the sun is most distinct on smooth facets.
  float alignment=max(0.,dot(reflected,sunVector));
  sky*=1.+1.9*gloss*smoothstep(.57,.98,alignment);
  vec3 diffuseSky=vec3(.24,.32,.41)*sky*fresnel*occlusion;
  float strength=smoothstep(.0,.12,facing)*gloss;
  #ifdef PLANT
    // Narrow blades reflect the broad sky without points of direct light.
    return strength*diffuseSky;
  #else
    // Reuse the reflected ray for the solar highlight. Spread unresolved
    // highlights and reduce their peak so a facet cannot flash on a step.
    vec3 dx=dFdx(n),dy=dFdy(n);
    float power=2.5+39.*gloss*gloss;
    float resolved=1./(1.+.84*power*(dot(dx,dx)+dot(dy,dy)));
    float glint=pow(alignment,power*resolved)*resolved;
    float lit=smoothstep(.0,.18,dot(n,sunVector))*direct;
    return strength*(diffuseSky+vec3(.87,.75,.56)*lit*glint*(.48+fresnel));
  #endif
}
`

// Use the actual coverage left by the overlapping layers of the forest floor.
// Porous moss absorbs rain, curled leaves catch it on their waxy upper face.
// Fine changes of height and tone break up the film on compressed earth.
export const groundRain=`
  float mossShare=mix(mossFactor*(.96-.61*dry)*(1.-hollow*.63)*(1.-leafLayer),bedMoss,bed)*(1.-path);
  float leafShare=mix(autumnLeaves,1.,leafLayer)*(1.-bed)*(1.-path);
  float pockets=.42*grain+.31*fleck+.27*clods;
  float wet=smoothstep(.32,.74,water+.32*(pockets-.5));
  float film=smoothstep(.35,.68,pockets+.28*(water-.5)+.46*(.32-c.g));
  float wax=leafShare*smoothstep(.045,.19,fall.r-fall.b);
  float smoothness=(.37+.24*path+.36*wax)*(1.-.84*mossShare);
  float pool=mud*smoothstep(.56,.91,silt);
  float roughness=mix(.87-wet*film*smoothness,.45,mud)-.22*pool;
  film=max(film,.87*mud);
  vec3 eye=normalize(cameraPosition-wp);
  c*=1.-wet*(.12+.18*film+.055*path-.11*mossShare)*vec3(1.05,1.,.91);
  c=lambert(c,norm,sun,sqrt(ao),.12)*(.86+.22*noise2(q*.36));
  // Only the deepest part of an existing rut has a nearly level film.
  // Keep the grit visible in diffuse light even under the reflection.
  vec3 top=normalize(mix(norm,vec3(0.,1.,0.),.18*wet*film+.72*pool));
  float shine=mix(.38+(.62-.25*wet)*film,.96,pool)*(1.-.69*mossShare);
  c+=rainReflection(top,eye,roughness,sun,ao)*shine;
`
