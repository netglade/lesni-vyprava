    // D — damp spruce woods. A soft ridge under the moss, a ragged
    // living edge and loose, higher needles crossing it independently.
    vec2 dFlow=q+vec2(trough-.5,clods-.5)*.24;
    float dHills=noise2(dFlow*1.16+vec2(6.7,-3.1));
    float dLobes=noise2(turn*dFlow*3.13+vec2(-2.2,9.3));
    float dSponge=.38*dHills+.23*dLobes+.19*gust+.12*grain+.08*clods;
    float dLevel=dSponge+.023+.16*(tex.y-.41)-.068*pine-.096*hollow;
    float dCrest=smoothstep(.243,.711,dLevel);
    float dBorder=dLevel+.21*(green.g-.295)+.12*(fleck-.5)+.086*(rich.g-fresh.g);
    float dVelvet=smoothstep(.335,.518,dBorder);
    float dTop=smoothstep(.17,.79,tips)*(.34+.56*(1.-dCrest));
    float dCap=dVelvet*(1.-dTop);
    float dBark=smoothstep(.44,.77,.53*aged+.29*fleck+.18*trough);
    vec3 dGold=mix(fibres*vec3(.982,.944,.873),oldLayer,.29*dBark*(1.-tips));
    dGold=mix(dGold,duff,.09+.09*aged);
    vec3 dPile=green*mix(vec3(.633,.849,.902),vec3(.82,1.028,.813),dCrest);
    dPile+=vec3(.018,.021,.036)+green.g*vec3(.0,.014,.052);
    dPile*=.83+.18*dCrest+.11*dLobes;

    // Convert the gentle ridge to a world-space slope. Fine leaf colour
    // breaks up the outline but never turns into a noisy normal field.
    vec2 dU=dFdx(q),dV=dFdy(q);
    float dJac=dU.x*dV.y-dU.y*dV.x;
    vec2 dRamp=vec2(dFdx(dCrest),dFdy(dCrest));
    vec2 dSlope=vec2(dRamp.x*dV.y-dRamp.y*dU.y,dRamp.y*dU.x-dRamp.x*dV.x);
    dSlope*=.081*sign(dJac)/max(1.0e-10,abs(dJac));
    dSlope*=inversesqrt(1.+6.*dot(dSlope,dSlope));
    dPile*=clamp(.984+dot(dSlope,vec2(-.35,.61)),.81,1.12);
    duffN=mix(duffN,vec2(-dSlope.x,dSlope.y)+.39*baseN+.16*fineN,dCap);
    duff=mix(dGold,dPile,dCap);
    duff*=1.-.112*(1.-abs(2.*dVelvet-1.))*(1.-tips);
    bed=settled*(.965-.052*tint.r);
