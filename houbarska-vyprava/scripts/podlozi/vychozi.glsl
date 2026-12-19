  #ifdef GROUND
    vec2 soil=vec2(q.x,-q.y);
    vec2 bedUV=soil*.452;
    vec3 rich=texture2D(ground,bedUV).rgb;
    vec3 green=texture2D(moss,q*.46+.02*rich.rg).rgb;
    vec3 fall=texture2D(litter,soil*.72).rgb;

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
    vec3 firNeedles=textureGrad(needles,firUV,fx,fy).rgb;
    vec3 pineNeedles=textureGrad(needles,pineUV,px,py).rgb;
    vec3 fresh=mix(firNeedles,pineNeedles,pine);
    float tufts=noise2(q*.76)*.52+tex.y*.43+noise2(q*3.8)*.16+green.g*.18;
    float mossFactor=smoothstep(.43,.75,tufts);
    float n=noise2(q*.53)*.56+noise2(q*1.45)*.26+noise2(q*4.)*.12+rich.g*.18;
    float edge=tex.x+n*.54-.27+.146*(noise2(q*8.)-.5)+.095*(fresh.r-.5);
    float path=1.-smoothstep(.296,.694,edge);
    float dry=1.-smoothstep(.27,.633,n+tex.y*.4-.15-autumn*.09);
    float autumnLeaves=clamp(.05+.85*autumn*autumn+smoothstep(.48,.82,noise2(q*.256))*.51,0.,.9);
    vec3 mulch=mix(rich*vec3(.97,.96,.83),fall*.94,autumnLeaves);
    mulch=mix(mulch,fresh*vec3(.79,.74,.66),dry*(.16+.38*cover));
    c=mix(mulch,green*vec3(.87,.968,.86),mossFactor*(.96-.61*dry));
    float hollow=1.-smoothstep(.19,.8,ao);
    c=mix(c,mix(fresh*.79,fall*.88,.36+.64*autumnLeaves),hollow*.63);
    float leafBed=smoothstep(.33,.86,tint.r*.78+.32*noise2(q*3.48)+.17*fleck-.14);
    c=mix(c,fall*vec3(1.11,.987,.87),leafBed*(.59+.32*autumn));

    // Damp moss islands interrupt the mat. At their fringes, individual
    // needles and the tips of the moss break through the neighbouring layer.
    float wet=smoothstep(.43,.71,tex.y)*smoothstep(.56,.74,tufts);
    float scatter=.79*(drift-.5)+.26*(fresh.r-green.g-.16);
    float settled=smoothstep(.105,.74,cover+scatter-tint.r*(.075+.13*autumn));
    // Older pockets have lost the loose top layer. Expose pieces of bark,
    // small sticks and dark humus in the gaps rather than tinting the mat.
    float clods=noise2(q*vec2(2.84,4.63)+vec2(trough,-gust)*.87);
    float creases=.37*clods+.28*trough+.19*grain+.16*fleck;
    float depth=creases+.27*(fresh.g-fall.g-.13)+.18*(fresh.r-rich.r-.09);
    float aged=1.-smoothstep(.31,.635,depth);
    float hummocks=smoothstep(.495,.73,.32*gust+.27*grain+.15*fleck+.31*green.g+.12*tex.y);
    float live=max(wet,.67*hummocks*(1.-.66*dry));
    float bed=settled*(1.-.83*live*(1.-.74*hollow));
    vec3 chestnut=mix(vec3(.705,.615,.512),vec3(.832,.744,.622),pine);
    vec3 duff=max(vec3(.045),fresh*1.16-vec3(.102,.083,.061))*chestnut;
    vec3 oldLayer=mix(rich*vec3(.707,.676,.611),fall*vec3(.76,.732,.704),.36+.47*grain);
    float wornThrough=(.065+.67*aged)*(.98-.19*pine);
    duff=mix(duff,oldLayer,wornThrough);
    duff*=.708+.29*drift+.08*dry+.13*grain+.069*fleck;

    // Unbias the scanned tangent normals. The relief of the older floor
    // remains underneath the needles, even on the unlit side of a trunk.
    vec2 fineN=textureGrad(needlesN,firUV,fx,fy).xy*2.-1.1;
    vec2 longN=textureGrad(needlesN,pineUV,px,py).xy*2.-1.1;
    vec2 baseN=texture2D(groundN,bedUV).xy*2.-1.;
    vec2 duffN=mix(fineN*turn,longN,pine)*(1.08-.55*wornThrough)+baseN*(.26+.63*wornThrough);
    float relief=dot(duffN,vec2(-.49,.77));
    duff*=clamp(1.015+.236*relief-.108*length(duffN),.79,1.1);
    /* PROPOSALS */
    c=mix(c,duff,bed);
    vec2 road=soil*.585+vec2(.009,-.017)*noise2(q*1.48);
    vec3 dirt=texture2D(trail,road).rgb;
    float worn=1.-smoothstep(.025,.16,abs(edge-.275+sin(q.y*3.)*.03));
    dirt=mix(dirt*1.69,fresh*vec3(.87,.86,.81),.14+n*.31);
    dirt=mix(dirt,rich,.26*smoothstep(.18,.75,edge));
    vec3 gravel=textureGrad(surface,fract(soil*.62)*.484+vec2(.508,.008),dFdx(soil)*.30008,dFdy(soil)*.30008).rgb;
    float stones=.52+.16*worn+.24*noise2(soil*1.6);
    dirt=mix(dirt,gravel*vec3(1.,1.005,1.06),stones);
    dirt*=.8+worn*.2+.22*grain;
    dirt=mix(dirt,duff,.35*bed*smoothstep(.19,.58,edge));
    c=mix(c,dirt,path);
    vec2 bump=mix(baseN,duffN,.1+.11*dry+.79*bed);
    bump=mix(bump,texture2D(trailN,road).xy*2.-1.,path*.89);
    norm=normalize(norm+vec3(bump.x,0.,-bump.y)*1.31);
    float sun=sunAt(wp,normalize(N));
    float spec=pow(max(0.,dot(norm,normalize(normalize(cameraPosition-wp)+sunVector))),18.);
    c=lambert(c,norm,sun,sqrt(ao),.12)*(.86+.22*noise2(q*.36));
    c+=spec*sun*vec3(.14,.125,.095)*(1.-.63*bed);
  #endif
