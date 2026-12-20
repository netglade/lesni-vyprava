import {soilSampling} from './soil-sampling.js'
import * as T from './vendor/three.module.min.js'
import {random,terrainSurface,moisture,pathDist,treadAt} from './ecology.js'
import {footRadius} from './mushrooms.js'
import {footprints,harvestPressure} from './groundcover.js'
import {cellSize as span,litterCells,litterAtPoint,floorSample,canopyContribution} from './litter-field.js'
import {lighting,noise,mossCover} from './light.js'
import {contactMap,contactTrace,contactPatch} from './ground-contact.js'
import {leafIndices,leafMask,selectLeaves} from './vegetation-lod.js'
import {unpackGeometry} from './geometry-transfer.js'

const {sin,cos,PI,floor,min,max}=Math,tau=2*PI
const fallen=[0x865436,0x765034,0x673f27,0x975e36,0xa57444,0xb18448,0xb57d39]
const humus=[0x4d3924,0x68462a,0x523d2b,0x755737,0x795b39,0x594631,0x755435]
const honey=[0xb48538,0xc6a349,0xd8b855,0xb59943,0xe7be50,0xd69b36,0xd7b34b]
const spruceNeedles=[0x412f1e,0x6a4628,0x725335,0x8c6b3f,0x945631,0x7d613d,0xaf8147,0x6f6036]
const pineNeedles=[0x694229,0x835634,0x755332,0x94613c,0xa97042,0xb38652,0xc49961]
const straw=[0x718036,0x727c37,0x566628,0x515e23,0x796431]

// A tile contains thousands of slivers. Write them once into reusable
// buffers, then give each live mesh only its populated range.
function grow(buffer){
  const next=new buffer.constructor(buffer.length*2)
  next.set(buffer)
  return next
}
function build(pockets,avoid,month,buffers,trees,feet){
  const ground=terrainSurface(),faces=[],far=[]
  let {pos,uv,tone,soil}=buffers,verts=0
  const autumn=max(0,min(1,(month-8)*.5))
  function vertex(x,z,h,col,k,u=0,v=-1){
    if(verts===soil.length){
      pos=buffers.pos=grow(pos);uv=buffers.uv=grow(uv)
      soil=buffers.soil=grow(soil);tone=buffers.tone=grow(tone)
    }
    const y=ground(x,z),i=verts++,j=i*3
    pos[j]=x;pos[j+1]=y+h;pos[j+2]=z
    soil[i]=y;uv[i*2]=u;uv[i*2+1]=v
    tone[j]=min(255,(col>>16)*k);tone[j+1]=min(255,((col>>8)&255)*k);tone[j+2]=min(255,(col&255)*k)
    return i
  }
  function strip(a,b,c,d){faces.push(a,b,d,b,c,d)}
  const free=(x,z,r)=>pathDist(x,z)>.42+r&&!avoid.near(x,z,r)

  // Two cupped sides of one leaf meet along its bent midrib. Curl the
  // margins independently and leave the petiole just above the humus.
  function leaf(x,z,a,l,rnd,loose=false,age=0,layer=0,birch=false,archLift=0){
    if(!loose&&!free(x,z,l*.79))return
    const X=cos(a),Z=sin(a),w=l*(.237+.111*rnd()),bend=(rnd()-.5)*.24
    const hue=(age>.56?humus:birch?honey:fallen)[floor(rnd()*(4+3*autumn))],light=(.87+.31*rnd())*(archLift?.9+archLift*.072:1)
    const roll=rnd()-.5,curl=(.064+(loose?.53:.32)*rnd()**2)*(1-.83*age)
    const lift=.00086+(.00044+.004*rnd()**2)*(1-.81*age)+layer
    const start=verts
    let prev
    for(let i=0;i<8;i++){
      const v=i/7,arch=sin(PI*v),width=w*arch**.71*(birch?1.54-v:1.17-.43*v)*(1-.19*age)
      const along=l*(v-.47),mid=l*arch*bend
      const h=lift+l*(.026*arch+curl*.69*v**4+.051*(1-v)**4)+archLift*.0053*arch
      const k=verts
      if(i===0||i===7){
        vertex(x+X*along,z+Z*along,h,hue,light,0,v)
        if(i===7)faces.push(prev,prev+1,k,prev+1,prev+2,k)
        prev=k
        continue
      }
      for(let j=-1;j<=1;j++){
        const side=j*width*(1.06-(.19+.44*age)*rnd()),d=mid+side
        const rise=h+Math.abs(side)*(curl+(.18+roll*j*.34)*(1-.7*age))+l*.018*arch*rnd()
        vertex(x+X*along-Z*d,z+Z*along+X*d,rise,hue,light*(j?.88+.17*rnd():1.06),j,v)
      }
      if(i===1)faces.push(prev,k+1,k,prev,k+2,k+1)
      else{
        strip(prev,prev+1,k+1,k)
        strip(prev+1,prev+2,k+2,k+1)
      }
      prev=k
    }
    // Keep the tip, heel and two pairs of curled edges, omitting the stalk.
    const left=start+4,right=start+6,end=verts-1
    far.push(start,left,right,left,left+9,right,right,left+9,right+9,left+9,end,right+9)
    const s=verts
    for(const t of [0,1])for(const side of [-1,1]){
      const d=-l*(.47+.159*t),w=side*.00083
      vertex(x+d*X-w*Z,z+d*Z+w*X,lift+.051*l*(1-t),hue,.69)
    }
    strip(s,s+1,s+3,s+2)
  }

  // The heel touches the soil. Each successively drier blade rides on
  // the previous midrib, then falls back to the ground at its far end.
  function pile(x,z,a,rnd){
    const l=.076+.049*rnd(),count=3+floor(3*rnd()),side=rnd()<.5?1:-1
    if(!free(x,z,1.35*l))return
    const base=a+tau*rnd()
    for(let i=0;i<count;i++){
      const d=(i-count*.5)*l*.153,w=(rnd()-.5)*l*.38
      leaf(x+d*cos(a)-w*sin(a),z+d*sin(a)+w*cos(a),base+i*side*.56+rnd()*.81,
        l*(.76+.38*rnd()),rnd,true,max(.03,.94-.88*i/(count-1)-.13*rnd()),0,false,i)
    }
  }

  // A small angular break and an occasional short fork on a snapped spray.
  function twig(x,z,a,l,w,rnd,branch=false){
    if(!free(x,z,l+w))return
    const first=verts,bend=(rnd()-.5)*.55
    const wet=moisture(x,z)
    const hue=rnd()<.74-.55*wet?0x795237:0x493828
    let elbow
    for(let i=0;i<=3;i++){
      const t=i/3,b=a+bend*t,X=cos(b),Z=sin(b)
      const u=x+l*t*X,v=z+l*t*Z,r=w*(1-.67*t),h=r*.67+(.011-.008*wet)*sin(PI*t)
      if(i===1)elbow=[u,v]
      for(let j=0;j<4;j++){
        const phi=j*PI*.5+.32,d=cos(phi)*r
        const k=vertex(u-Z*d,v+X*d,h+sin(phi)*r,hue,.8+.22*sin(phi)+.1*rnd())
        if(i){
          const n=first+i*4+(j+1)%4
          strip(k-4,n-4,n,k)
        }
      }
    }
    faces.push(first,first+1,first+2,first,first+2,first+3)
    if(!branch&&rnd()<.63)twig(...elbow,a+(rnd()<.5?1:-1)*(.5+.56*rnd()),l*.43,w*.52,rnd,true)
  }

  function sedge(x,z,rnd,wet){
    if(!free(x,z,.155))return
    const height=.058+.061*rnd()+.034*wet,phase=tau*rnd(),count=8+floor(9*rnd())
    for(let i=0;i<count;i++){
      const a=phase+i*2.39996+.41*rnd(),X=cos(a),Z=sin(a),length=height*(.45+.55*rnd())
      const lean=.24+.69*rnd(),w=.00085+.00153*rnd(),start=verts
      const hue=straw[floor(rnd()*(wet>.55?4:5))],twist=(rnd()-.5)*2
      for(let j=0;j<=4;j++){
        const t=j/4,d=.012+length*lean*t**1.63,h=-.006+length*t*(1.48-1.11*lean*t)
        const b=a+twist*t,k=start+j*2
        if(j===4){vertex(x+X*d,z+Z*d,h,hue,1.12);faces.push(k-2,k-1,k);continue}
        for(const s of [-1,1]){
          const off=s*w*(1-.67*t)
          vertex(x+X*d-sin(b)*off,z+Z*d+cos(b)*off,h,hue,(.54+.61*t)*(1+s*.12))
        }
        if(j)strip(k-2,k-1,k+1,k)
      }
    }
  }

  // Short, stiff spruce needles often land crosswise. Pine fascicles bow
  // apart but remain joined at the torn sheath. Distinct heights and rolls
  // make the top layer catch low raking light as the player kneels down.
  function needle(x,z,a,l,rnd,paired,lift,arch=0){
    const dx=cos(a),dz=sin(a),w=(paired?.00046:.00053)+.00031*rnd()
    const n=paired||arch||rnd()<.29?2:1,curve=(rnd()-.5)*l*(paired?.19:.076)
    const palette=paired?pineNeedles:spruceNeedles
    const hue=palette[floor(palette.length*rnd())],tip=.00025+rnd()**2*.00261
    const roll=.65*(rnd()-.5)
    for(let i=0;i<=n;i++){
      const t=i/n,k=verts,bend=t*(1-t)*4
      for(let sign=-1;sign<=1;sign+=2){
        const d=curve*bend+sign*w*(1-.62*t**3)
        const h=lift+tip*t+(.00057+.029*l+arch)*bend+sign*w*roll
        vertex(x+dx*l*t-dz*d,z+dz*l*t+dx*d,h,hue,.85+.22*t+sign*(.09+roll*.17),sign,-2-t)
      }
      if(i)strip(k-2,k-1,k+1,k)
    }
  }
  function needles(x,z,a,rnd,pine,drift){
    const count=1+floor((pine?.73:2.05)*drift+rnd())
    for(let i=0;i<count;i++){
      const u=i?x+.089*(rnd()-.5):x,v=i?z+.089*(rnd()-.5):z
      const angle=i?a+(rnd()-.5)*(rnd()<.49?2.16:tau):a
      const l=pine?.031+.039*rnd():.0105+.0135*rnd()**.57
      const lift=.00062+.0029*rnd()**1.74
      needle(u,v,angle,l,rnd,pine,lift)
      if(pine&&rnd()<.66)needle(u,v,angle+.073+.328*rnd(),l*(.82+.24*rnd()),rnd,true,lift)
    }
  }

  // A low fan builds up where a stone or a root stops the drifting
  // needles. The longest pairs bend over the shorter, tangled layer.
  function driftPile({bank,broad,fir,pine}){
    const {x,z,dx,dz,length,breadth,a,seed}=bank,rnd=random(seed^0x7725ce)
    const deposit=fir+pine-fir*pine
    const leaves=(.38+autumn)*broad*(2.5+3*rnd())
    for(let i=0;i<leaves;i++){
      const u=(rnd()-.5)*length*1.35,v=(rnd()-.5)*breadth
      pile(x+u*dx-v*dz,z+u*dz+v*dx,a,rnd)
    }
    const count=floor(deposit*length*(bank.depth>0?810+405*rnd():342+219*rnd()))
    for(let i=0;i<count;i++){
      const u=(rnd()+rnd()-1),v=(rnd()+rnd()-1)
      const side=v*breadth+(bank.depth>0?.4*length*u*u:0)
      const X=x+dx*u*length-dz*side,Z=z+dz*u*length+dx*side
      const pair=rnd()*(fir+pine)<pine,l=pair?.041+.033*rnd():.013+.015*rnd()
      if(!free(X,Z,.61*l))continue
      const t=a+Math.PI*floor(2*rnd())+.72*u+(rnd()-.5)*(rnd()<.72?1.54:tau)
      const arch=(1-u*u)*(1-v*v)*rnd()**1.5*.014
      const foot=.0008+.0025*rnd()
      needle(X,Z,t,l,rnd,pair,foot,arch)
      if(pair&&rnd()<.73)needle(X,Z,t+.084+.31*rnd(),l*.87,rnd,true,foot,arch*.78)
    }
  }

  // Cone scales and broken tips collect in the same hollows. The light
  // torn end and the raised, darker shoulders interrupt the fine fibres.
  function fragment(x,z,a,rnd){
    const scale=rnd()<.52,dx=cos(a),dz=sin(a)
    const l=scale?.012+.016*rnd():.036+.071*rnd()
    const w=scale?.004+.007*rnd():.0013+.0017*rnd()
    const bark=rnd()<.55?0x563325:0x735037,curve=(rnd()-.5)*.24
    for(let i=0;i<4;i++){
      const t=i/3,bend=l*curve*t*(1-t),k=verts
      const width=w*(scale?.21+.72*t+.27*sin(PI*t):1-.54*t)
      const lift=.00065+.0021*sin(PI*t)+(scale?.0038*t*t:0)
      for(let j=-1;j<=1;j++){
        const d=bend+j*width*(.79+.31*rnd())
        const u=(t-.47)*l-(scale&&i===3?.0021*j*j:0)
        const h=lift+width*(j?.08:.72)+.00044*rnd()
        vertex(x+dx*u-dz*d,z+dz*u+dx*d,h,i===0?0xaf895f:bark,(j?.77:.95)+.24*rnd())
      }
      if(i){
        strip(k-3,k-2,k+1,k)
        strip(k-2,k-1,k+2,k+1)
      }
    }
  }

  // Sample a continuous wind-blown layer, including empty stretches between
  // finds. The cells only stream the geometry. Tree influence, furrows and
  // the prevailing wind are evaluated in world coordinates across their rims.
  function scatter({x:x0,z:z0,trees,overstory,seed,stems}){
    // Slide only a blade that actually overlaps the stem. Its inner edge
    // curls up against the foot. The same leaf stays put after harvesting.
    function rest(first,x,z,l){
      for(const f of stems){
        const dx=x-f.x,dz=z-f.z,d=Math.hypot(dx,dz)
        if(d>f.r+.7*l)continue
        const nx=d?dx/d:1,nz=d?dz/d:0
        const gap=i=>(pos[3*i]-f.x)*nx+(pos[3*i+2]-f.z)*nz-f.r
        let push=0
        for(let i=first;i<verts;i++)push=max(push,-gap(i))
        if(!push)continue
        for(let i=first;i<verts;i++){
          const fold=max(0,1-(gap(i)+push)/(.6*l))
          const h=pos[3*i+1]-soil[i]+fold*min(push,.027)
          pos[3*i]+=nx*push;pos[3*i+2]+=nz*push
          soil[i]=ground(pos[3*i],pos[3*i+2])
          pos[3*i+1]=soil[i]+h
        }
      }
    }
    const rnd=random(seed),flakes=random(seed^0x79b56),drifts=random(seed^0x96471),load=[0,0,0]
    for(let i=0;trees.length&&i<span*span*232;i++){
      const x=x0+span*rnd(),z=z0+span*rnd()
      const trail=pathDist(x,z)
      if(trail<.28+rnd()*.36)continue
      const [broad,fir,pine]=litterAtPoint(trees,x,z,load)
      const conifer=fir+pine-fir*pine,canopy=max(broad,conifer)
      if(canopy<.025)continue
      const hollow=ground(x-.19,z-.08)+ground(x+.19,z+.08)-2*ground(x,z)
      const wind=noise(x*.81,z*.81)
      const folds=noise(x*2.7-z*1.6+wind*2,z*1.19+x*.74)
      const drift=T.MathUtils.smoothstep(.35*wind+.65*folds+6*hollow,.27,.87)
      const density=(.23+1.17*drift)*T.MathUtils.smoothstep(trail,.28,.84)
      const angle=wind*3+(rnd()-.5)*(rnd()<.6?2.16:tau)
      if(broad>.12&&drift>.67&&hollow>.001&&drifts()<.141*broad*(.4+autumn))
        pile(x,z,angle,drifts)
      if(trail>.49&&rnd()<density*(.018*canopy+.47*broad)*(.46+.83*autumn)){
        const first=verts,l=.05+.08*rnd()
        // Dark, ragged leaves settle into moist hollows while young
        // leaves stay curled above them. Age varies within each drift.
        const age=T.MathUtils.smoothstep(.44*moisture(x,z)+.23*drift+.53*flakes()-.16*autumn,.24,.89)
        leaf(x,z,angle,l,rnd,true,age)
        rest(first,x,z,l)
      }else if(rnd()<density*conifer*.86){
        needles(x,z,angle,rnd,rnd()*(fir+pine)<pine,drift)
        if(flakes()<.028)fragment(x,z,angle+.66*flakes(),flakes)
      }
    }
    // Small birch leaves drift further than fresh litter around the trunk.
    // Use their own stream so needles and the banks of paths stay fixed.
    const sources=overstory.filter(s=>s.type==='briza')
    const fall=random(seed^0xb29c3)
    for(let i=0;sources.length&&i<span*span*74;i++){
      const x=x0+span*fall(),z=z0+span*fall()
      if(pathDist(x,z)<.52)continue
      let birch=0
      for(const s of sources)birch+=canopyContribution(s,x,z)
      const eddy=noise(.81*x,.81*z),bank=noise(2.1*x-.84*z+eddy,.93*z+.63*x)
      const drift=.08+.92*T.MathUtils.smoothstep(.57*bank+.43*eddy,.28,.67)
      if(fall()>=birch*drift*(.43+.9*autumn))continue
      const l=.041*(1+.69*fall()),first=verts
      leaf(x,z,eddy*4+fall()*3.6,l,fall,true,fall()*(.56+.26*moisture(x,z)),0,true)
      rest(first,x,z,l)
    }
    // Independent deposits collect on alternating banks. Keep the original
    // canopy scatter stable when a drift crosses a streaming cell boundary.
    if(!trees.length||pathDist(x0+span/2,z0+span/2)>1.1+span)return
    const bank=random(seed^0x936a72)
    for(let i=0;i<span*span*34;i++){
      const x=x0+span*bank(),z=z0+span*bank(),d=pathDist(x,z)
      if(d<.24||d>1)continue
      const {edge,fade}=treadAt(x,z,d)
      if(Math.abs(edge-1.05)>.19+.19*bank()+fade*.14)continue
      const pocket=noise(.94*x+.26*z,1.36*z-.56*x)
      const [broad]=litterAtPoint(trees,x,z,load)
      if(bank()>(.45+.53*broad+.23*fade)*(.61+.87*autumn)*T.MathUtils.smoothstep(pocket,.15,.69))continue
      const wet=moisture(x,z),wind=3*noise(x*.81,z*.81),count=3+floor(bank()*9)
      for(let j=0;j<count;j++){
        const a=tau*bank(),r=.18*Math.sqrt(bank()),X=x+r*cos(a),Z=z+r*sin(a)
        const l=.061+.079*bank()
        if(pathDist(X,Z)<.19||avoid.near(X,Z,.77*l))continue
        const age=T.MathUtils.clamp(.47*wet+.51*bank()-.31*autumn,0,.94)
        const layer=.013*(1-r/.18)*(j/count)
        leaf(X,Z,wind+(bank()-.5)*5.1,l,bank,true,age,layer)
      }
    }
  }

  // Reuse the surrounding stand's leaves and needles, with a separate
  // seed per obstacle. A few bunches snag against the uphill side.
  function caught(pocket){
    const {x,z,key,seed}=pocket,rnd=random(seed)
    const edge=pocket.edge=contactTrace(pocket,ground)
    const small=key==='twig'||key==='stick'
    const [broad,fir,pine]=floorSample(trees,x,z)
    const count=Math.ceil(edge.length*(small?.046:.098))
    for(let i=0;i<count;i++){
      const j=2*floor(rnd()*edge.length/2),u=edge[j],v=edge[j+1]
      if(pathDist(u,v)<.52||feet.near(u,v,.093))continue
      const drift=noise(u*5.8,v*5.8)
      if(drift<.19+.44*rnd())continue
      const bank=key==='block'||key==='stump'||key==='oldoak'
      const a=bank?Math.atan2(v-z,u-x)+1.85*(rnd()-.5):tau*rnd(),b=cos(a),c=sin(a)
      const uphill=ground(u+b*.067,v+c*.067)-ground(u,v)
      const d=(.011+.048*rnd())*(uphill<0?.67:1)
      const X=u+b*d,Z=v+c*d
      const first=verts
      if(rnd()<(.16+.74*broad)*(.52+.67*autumn)){
        leaf(X,Z,a+2.7*(rnd()-.5),.041+.057*rnd(),rnd,true,.2+.65*rnd())
      }
      if(rnd()<.16+.86*max(fir,pine)){
        const long=rnd()*(fir+pine)<pine
        for(let k=0;k<2+floor(5*drift);k++){
          const angle=a+.71+1.93*rnd(),l=long?.029+.037*rnd():.012+.019*rnd()
          needle(X+.046*(rnd()-.5),Z+.046*(rnd()-.5),angle,l,rnd,long,.001+.003*rnd())
        }
      }
      if(bank){
        // Lift the inner end against the bank. Leave the opposite end
        // resting on its own terrain triangle instead of tilting the bed.
        for(let k=first;k<verts;k++){
          const gap=(pos[3*k]-u)*b+(pos[3*k+2]-v)*c
          const fold=1-T.MathUtils.smoothstep(gap,-.006,.025)
          pos[3*k+1]+=fold*(uv[k*2+1]<0?.009:.016)
        }
      }
      if(small||mossCover(X,Z,month,trees)<.25+.49*rnd())continue
      // Short clumps at the seam break the silhouette even at grazing angles.
      const hue=pickMoss(rnd()),h=.011+.017*rnd()
      for(let k=0;k<18;k++){
        const dir=tau*rnd(),r=.035*rnd(),dx=cos(dir),dz=sin(dir)
        const px=X+r*dx,pz=Z+r*dz,l=h*(1-.64*r/.035)*(.62+.65*rnd())
        const w=.0011+.0017*rnd(),t=.007*rnd()
        const n=vertex(px+dz*w,pz-dx*w,-.001,hue,.45)
        vertex(px-dz*w,pz+dx*w,-.001,hue,.54)
        vertex(px+dx*t,pz+dz*t,l,hue,1.08+.43*rnd())
        faces.push(n,n+1,n+2)
      }
    }
  }
  function pickMoss(t){return t<.33?0x687a29:t<.68?0x536927:0x798735}
  for(const pocket of pockets){
    if(pocket.geometry||pocket.chain){caught(pocket);continue}
    if(pocket.trees){scatter(pocket);continue}
    if(pocket.bank){driftPile(pocket);continue}
    if(pocket.sample){
      const {sample,seed,pine}=pocket,rnd=random(seed)
      if(sample==='leaf')leaf(0,0,1.1,.10,rnd,true)
      if(sample==='sedge')sedge(0,0,rnd,.74)
      if(sample==='needles')for(let i=0;i<8;i++)needles(.06*(rnd()-.5),.05*(rnd()-.5),tau*rnd(),rnd,pine,.86)
      if(sample==='fragment')fragment(0,0,.2,rnd)
      if(sample==='twig')twig(0,0,.15,.23,.004,rnd)
      continue
    }
    const {x,z,a,seed,wet,conifer,birch,pine}=pocket,rnd=random(seed)
    const X=cos(a),Z=sin(a),width=.113+.181*rnd(),reach=.158+.224*rnd()
    const amount=(13+17*rnd())*(.78+.61*autumn)*(conifer?.17:1)
    for(let i=0;i<amount;i++){
      const t=tau*rnd(),r=rnd()**.69*(i===0?1.64:1)
      const u=reach*r*cos(t),v=width*r*sin(t),l=(.05+.064*rnd())*(birch?.73:1)
      leaf(x+u*X-v*Z,z+u*Z+v*X,a+t+rnd()*3,l,rnd,false,min(1,wet*r))
    }
    if(conifer){
      const count=14+floor(23*rnd())
      for(let i=0;i<count;i++){
        const d=reach*rnd(),v=width*(rnd()-.5)
        const px=x+d*X-v*Z,pz=z+d*Z+v*X
        if(free(px,pz,.114))needles(px,pz,a+tau*rnd(),rnd,pine,.85)
      }
    }
    const twigs=rnd()*(conifer?2.36:1.55)
    for(let i=0;i<twigs;i++){
      const d=rnd()*.232
      twig(x+X*d,z+Z*d,a+(rnd()-.5)*3.2,.106+.19*rnd(),.0022+.0044*rnd(),rnd)
    }
    if(rnd()<.18+.48*wet){
      const d=.12+.21*rnd(),side=(rnd()-.5)*.52
      for(let i=0,n=1+floor(2.6*rnd());i<n;i++){
        const u=d+rnd()*.096,v=side+rnd()*.137
        sedge(x+u*X-v*Z,z+u*Z+v*X,rnd,wet)
      }
    }
  }
  if(!verts)return null
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pos.slice(0,verts*3),3))
  g.setAttribute('soil',new T.BufferAttribute(soil.slice(0,verts),1))
  g.setAttribute('tone',new T.BufferAttribute(tone.slice(0,verts*3),3,true))
  g.setAttribute('uv',new T.BufferAttribute(uv.slice(0,verts*2),2))
  leafIndices(g,faces,far)
  return g
}

const split=5,limit=11
function material(uniforms,low=0){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms,defines:{LOW_DETAIL:low},
    vertexShader:`
      ${uniforms.soilMap?soilSampling:''}
      ${harvestPressure}
      attribute float soil;
      attribute vec3 tone;
      varying vec3 wp,col;
      varying vec2 st;
      void main(){
        st=uv;col=tone;wp=position;
        ${uniforms.soilMap?'wp.y+=soilLift(wp.xz);':''}
        if(reach.w>0.&&distance(wp.xz,reach.xz)<.175){
          float press=reach.w*(1.-smoothstep(.055,.175,distance(wp.xz,reach.xz)));
          wp.y-=.87*(position.y-soil)*press*max(inFrontOfStem(wp,towardPlayer()),toolPressure(wp));
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:lighting+leafMask+`
      varying vec3 wp,col;
      varying vec2 st;
      void main(){
        float coverage=maskLeaf(wp,${split}.0,${limit}.0);
        vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
        if(n.y<0.)n=-n;
        vec3 base=col;
        float speck=noise2(wp.xz*286.);
        if(st.y>=0.){
          float x=abs(st.x),v=st.y;
          float age=noise2(wp.xz*69.);
          float along=v*7.7-x*(1.56-.41*x)+.07*speck;
          float rib=1.-smoothstep(.0,.049,x);
          float lines=(1.-smoothstep(.025,.088,abs(fract(along)-.5)))*(1.-x);
          float detail=1.-smoothstep(1.05,3.8,distance(wp,cameraPosition));
          float edge=smoothstep(.78,.97,x);
          if(edge*(1.-age)>.54+.33*speck)discard;
          base*=.69+.29*age+.19*speck-.13*edge+detail*(.28*rib+.17*lines);
        }else if(st.y<-1.5){
          float spine=1.-smoothstep(.0,.31,abs(st.x));
          base*=.87+.16*speck+.18*spine;
        }else base*=.79+.31*speck;
        float ao=texture2D(shade,wp.xz*(1./144.)+.5).r;
        vec3 c=lambert(base,n,.70*sunAt(wp,n),.28+.65*sqrt(ao),.11);
        gl_FragColor=vec4(pow(max(vec3(.0),exposed(c,wp)),vec3(2.2)),coverage);
        #include <colorspace_fragment>
      }`
  })
}

// Keep only the pocket locations for distant stands. The independent stream
// per root gap also keeps colours and bends stable after a tile is evicted.
function staging(){
  const capacity=8192
  return {pos:new Float32Array(capacity*3),uv:new Float32Array(capacity*2),
    tone:new Uint8Array(capacity*3),soil:new Float32Array(capacity)}
}
export function duffStudy(sample,seed,pine,uniforms){
  const geo=build([{sample,seed,pine}],footprints(),10,staging())
  geo.setDrawRange(0,geo.groups[0].count)
  return new T.Mesh(geo,material(uniforms))
}
export function duffBuilder(world,tiles){
  const buffers=staging(),feet=footprints(),avoid=footprints()
  for(const f of world.finds)feet.add(f.x,f.z,f.id?footRadius(f):.029)
  for(const f of world.finds)avoid.add(f.x,f.z,f.id?footRadius(f)+.027:.158+.098*f.scale)
  for(const t of world.trees)avoid.add(t.x,t.z,1.08*t.r)
  for(const r of world.rocks)avoid.add(r.x,r.z,r.r)
  return k=>{
    const pockets=tiles.get(k)
    const geometry=build(pockets,avoid,world.month,buffers,world.trees,feet)
    const patches=[]
    for(const p of pockets)if(p.edge){
      const patch=contactPatch(p)
      if(patch)patches.push(patch)
      p.edge=null
    }
    return {geometry,patches}
  }
}

// Scans are shared by many obstacles. Clone just one set of positions and
// indices per scan, never the source interleaved buffer or a scene object.
function scanData(g){
  const a=g.attributes.position,pos=new Float32Array(3*a.count)
  for(let i=0;i<a.count;i++){
    pos[3*i]=a.getX(i);pos[3*i+1]=a.getY(i);pos[3*i+2]=a.getZ(i)
  }
  return {pos,index:g.index.array.slice()}
}
export function restoreScans(tiles){
  for(const pockets of tiles.values())for(const p of pockets){
    const g=p.geometry
    if(g?.pos){
      g.attributes={position:new T.BufferAttribute(g.pos,3)}
      g.index=new T.BufferAttribute(g.index,1)
      delete g.pos
    }
  }
}

export function forestDuff(scene,world,uniforms,soil,streamed=false){
  const contact=contactMap(),tiles=new Map(),active=new Map(),scans=new Map()
  const mats=[material(uniforms),material(uniforms,1)]
  const buildHere=streamed?null:duffBuilder(world,tiles)
  const key=(i,j)=>i+256*j
  function addPocket(x,z,pocket){
    const k=key(floor(x/span),floor(z/span))
    if(!tiles.has(k))tiles.set(k,[])
    tiles.get(k).push(pocket)
  }
  // Index trees, never mushrooms. Removing a find cannot change this layer.
  for(const [k,cell] of litterCells(world.trees)){
    if(!cell.trees.length&&!cell.overstory.some(s=>s.type==='briza'))continue
    tiles.set(k,[{...cell,stems:[],seed:world.seed^Math.imul(k,0x6ab49f13)}])
  }
  for(const f of world.finds){
    if(!f.id)continue
    const stem={x:f.x,z:f.z,r:footRadius(f)}
    for(let i=floor((f.x-.17)/span);i<=floor((f.x+.17)/span);i++){
      for(let j=floor((f.z-.17)/span);j<=floor((f.z+.17)/span);j++){
        tiles.get(key(i,j))?.[0].stems.push(stem)
      }
    }
  }
  function trap(bank){
    const {x,z}=bank
    const [broad,fir,pine]=floorSample(world.trees,x,z)
    if(max(broad,fir,pine)>.09)addPocket(x,z,{bank,broad,fir,pine})
  }
  if(soil)for(const bank of soil.banks)trap(bank)
  let prev=null
  function remove(k,{mesh,patches}){
    contact.changed(patches)
    if(mesh){scene.remove(mesh);mesh.geometry.dispose()}
    active.delete(k)
  }
  function attach(k,{geometry,patches}){
    const mesh=geometry?new T.Mesh(geometry,mats):null
    if(mesh){mesh.matrixAutoUpdate=false;mesh.visible=false;scene.add(mesh)}
    active.set(k,{mesh,patches})
    contact.changed(patches)
    prev=null
  }
  function plan(eye,ahead,offer){
    const {x,z}=eye,i=floor(x/span),j=floor(z/span),near=new Set()
    const reach=Math.ceil((limit+6)/span)
    for(let a=i-reach;a<=i+reach;a++)for(let b=j-reach;b<=j+reach;b++){
      const k=key(a,b)
      if(!tiles.has(k))continue
      const dx=max(0,a*span-x,x-(a+1)*span),dz=max(0,b*span-z,z-(b+1)*span)
      const d=Math.hypot(dx,dz)
      const forward=Math.hypot(max(0,a*span-ahead.x,ahead.x-(a+1)*span),max(0,b*span-ahead.z,ahead.z-(b+1)*span))
      if(d>limit+3&&forward>limit)continue
      near.add(k)
      if(active.has(k)||d>limit+1.2&&forward>limit)continue
      if(buildHere)attach(k,buildHere(k))
      else offer(k,d-limit,{tile:k},data=>attach(k,{geometry:unpackGeometry(data.geometry),patches:data.patches}))
    }
    for(const [k,m] of active)if(!near.has(k))remove(k,m)
  }
  return {
    plan,
    source(){
      const {trees,finds,rocks,month}=world
      return {world:{trees,finds,rocks,month},tiles}
    },
    contact:contact.uniforms,
    addObstacle(p){
      const seed=world.seed^Math.imul(Math.round(p.x*1000),714287)^Math.imul(Math.round(p.z*1000),347791)
      let geometry=p.geometry
      if(streamed&&geometry){
        if(!scans.has(geometry))scans.set(geometry,scanData(geometry))
        geometry=scans.get(geometry)
      }
      addPocket(p.x,p.z,{...p,geometry,seed})
    },
    addTree(t,ring){
      if(t.h<9||t.r<.15||t.x*t.x+t.z*t.z>58*58)return
      const rnd=random(world.seed^Math.imul(t.index+1,0x68e31da4)^0x3e91be)
      const wet=min(1,max(0,moisture(t.x,t.z))),conifer=t.type==='smrk'||t.type==='borovice'
      // The mature root profile in roots.js has eight spans. Its last and
      // the next one's first sample straddle the depression that traps leaves.
      for(let j=8;j<ring.length;j+=9){
        const p=ring[j],q=ring[(j+1)%ring.length]
        const midX=(p.x+q.x)*.5,midZ=(p.z+q.z)*.5
        const a=Math.atan2(midZ-t.z,midX-t.x)+.21*(rnd()-.5)
        const d=.114+.3*rnd(),x=midX+d*cos(a),z=midZ+d*sin(a)
        if(soil&&pathDist(x,z)>.68)trap(soil.roots(x,z,a,world.seed^Math.imul(t.index+1,0x92d6b7)^j))
        if(rnd()>(conifer?.72:.94)+.08*wet||pathDist(x,z)<.52)continue
        addPocket(x,z,{x,z,a,wet,conifer,pine:t.type==='borovice',birch:t.type==='briza',seed:floor(rnd()*4294967296)})
      }
    },
    move(eye){
      const {x,z}=eye
      if(prev&&(prev.x-x)**2+(prev.z-z)**2<.35**2)return
      if(buildHere)plan(eye,eye)
      prev={x,z}
      for(const {mesh} of active.values()){
        if(mesh)mesh.visible=selectLeaves(mesh.geometry,eye,split+.4,limit+.4)
      }
      contact.move(eye,active.values())
    },
    dispose(){
      for(const [k,m] of active)remove(k,m)
      tiles.clear();mats.forEach(m=>m.dispose())
      contact.dispose()
    }
  }
}
