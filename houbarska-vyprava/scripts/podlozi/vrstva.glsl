// A, B, C and D share the same trees and the same lighting.
    if(proposal>.5){
      float scale=mix(.911,.476,pine);
      if(proposal>1.5&&proposal<2.5)scale*=1.24;
      vec2 hilite=soil*scale+vec2(trough,gust)*.022;
      vec2 inverse=turn*(hilite+vec2(.352,.685))*1.12;
      float fusion=smoothstep(.35,.66,.58*trough+.42*grain);
      vec2 gx=dFdx(hilite)*.74, gy=dFdy(hilite)*.74;
      vec4 matA=textureGrad(fibreMap,hilite,gx,gy);
      vec4 matB=textureGrad(fibreMap,inverse,turn*gx,turn*gy);
      float pick=smoothstep(.24,.76,fusion+(matA.a-matB.a)*.39);
      vec4 mat=mix(matB,matA,pick);
      vec3 fibres=mat.rgb*vec3(1.096,1.115,1.223);
      fibres-=.43*max(vec3(0.),fibres-vec3(.53,.381,.264));
      float tips=smoothstep(.11,.76,mat.a);
      // The local relief carries across wet patches and catches grazing light.
      vec2 ds=vec2(.00133,0.);
      vec2 hi=vec2(textureGrad(fibreMap,hilite+ds.xy,gx,gy).g,textureGrad(fibreMap,hilite+ds.yx,gx,gy).g);
      vec2 lo=vec2(textureGrad(fibreMap,inverse+ds.xy,turn*gx,turn*gy).g,textureGrad(fibreMap,inverse+ds.yx,turn*gx,turn*gy).g);
      vec2 rake=mix((matB.g-lo)*turn,matA.g-hi,pick);
      vec2 matN=rake*1.35+.32*baseN+.19*duffN;
      float ridge=.83+.24*gust+.124*grain+.16*(fleck-.5);
      float edgeMoss=clamp(.19*green.g+.28*gust+.31*trough+.24*grain+.17*tex.y+.065*fleck,0.,1.);
      if(proposal<1.5){
        // A. Loosely packed dry needles, crossed at several depths.
        float tuft=smoothstep(.705,.824,edgeMoss-.094*hollow);
        duff=mix(fibres*vec3(1.12,1.084,1.07),fresh*vec3(.86,.74,.62),.135)*ridge;
        duff=mix(duff,green*.84,tuft*(1.-tips*.58));
        duffN=matN;
        bed=settled;
      }else if(proposal<2.5){
        // B. Aged dark duff in the hollows, broken chips and uneven drifts.
        float stain=.34*clods+.21*trough+.29*grain+.16*fleck+.22*(fresh.r-fall.r);
        float clumps=smoothstep(.379,.686,stain);
        float dryPatch=.27+.68*clumps;
        vec3 humus=mix(rich*vec3(.615,.57,.53),fall*vec3(.79,.71,.64),.61+.28*fleck);
        vec3 scatter=mix(fibres*vec3(.98,.867,.79),duff,.22);
        duff=mix(humus,scatter,max(.84*tips,dryPatch))*ridge;
        float tuft=smoothstep(.618,.784,edgeMoss-.085*hollow);
        duff=mix(duff,green*vec3(.67,.75,.70),tuft*(1.-.91*tips));
        duffN=mix(baseN,matN,.47+.51*clumps);
        bed=settled;
      }else if(proposal<3.5){
        // C. Looser fallen branches and cone scales over a thinner needle layer.
        float tuft=smoothstep(.535,.740,edgeMoss-.048*hollow+.078*(rich.r-.29));
        float freshPatch=smoothstep(.28,.65,.34*trough+.35*grain+.21*fleck+.1*clods);
        vec3 lower=mix(fall*vec3(.88,.81,.71),duff,.53);
        duff=mix(lower,fibres*vec3(1.04,1.056,.996),max(.41+.51*freshPatch,tips))*ridge;
        duff=mix(duff,green*vec3(.825,.88,.79),tuft*(1.-.75*tips));
        duffN=mix(matN,baseN,.61*tuft);
        bed=settled;
      }else{
        /* MOSS */
      }
    }
