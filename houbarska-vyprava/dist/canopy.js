import {Vector3} from './vendor/three.module.min.js'
import {bough,twig,deadwood} from './branches.js'
import {pathDist,elevation,random} from './ecology.js'

const {PI,cos,sin,abs,min,max,floor,hypot}=Math,turn=PI*2
const vec=(x,y,z)=>new Vector3(x,y,z)
const mix=(x,y,u)=>x+(y-x)*u
const tip=(p,a,r,h)=>vec(p.x+cos(a)*r,p.y+h,p.z+sin(a)*r)
const tint=(c,k)=>c.map(x=>x*k)
const side=rnd=>rnd()<.5?1:-1

// Round the major forks before sweeping their cross sections. On a tight
// bend put one shoulder on each side of the old corner. Side branches and
// foliage query the finished geometry, including the collar at the trunk.
function scaffold(s,keys,widths,sides){
  const n=keys.length-1,pts=[keys[0]],thickness=[widths[0]],stations=[0]
  const oak=s.t.type==='dub'
  for(let i=1;i<n;i++){
    const prev=keys[i-1],p=keys[i],next=keys[i+1]
    const incoming=p.clone().sub(prev),outgoing=next.clone().sub(p)
    const a=incoming.length(),b=outgoing.length(),d=min(a,b)
    const turn=incoming.dot(outgoing)/(a*b)
    if(i>1&&d>.31&&turn<(oak?.63:.79)){
      const trim=min(d*.39,.36)
      pts.push(p.clone().lerp(prev,trim/a),p.clone().lerp(next,trim/b))
      thickness.push(mix(widths[i],widths[i-1],trim/a),mix(widths[i],widths[i+1],trim/b))
      stations.push(i-trim/a,i+trim/b)
    }else{
      const k=oak?.12:.235
      const smooth=p.clone().addScaledVector(outgoing,k*d/b).addScaledVector(incoming,-k*d/a)
      pts.push(smooth);thickness.push(widths[i]);stations.push(i)
    }
  }
  pts.push(keys[n]);thickness.push(widths[n]);stations.push(n)
  const along=bough(s,pts,thickness,sides,true)
  return (i,t,heading)=>{
    const u=i+t
    let j=0
    while(stations[j+1]<u)j++
    const v=(u-stations[j])/(stations[j+1]-stations[j])
    const p=along(j,v)
    // Buds on substantial limbs emerge close to the bark. Keep a little
    // of the rachis embedded, including on the inside of a curved limb.
    const radius=mix(thickness[j],thickness[j+1],v)
    if(heading!==undefined&&radius>.043){
      const tangent=along(j,min(1,v+.07)).sub(along(j,max(0,v-.07))).normalize()
      const outward=vec(cos(heading),.23,sin(heading)).projectOnPlane(tangent).normalize()
      p.addScaledVector(outward,.8*radius-.018)
    }
    return p
  }
}


// The upper stem divides into slender shoots. Preserve a little exposed
// wood below each spray, with the final bud reaching beyond the taper.
function leaderShoot(s,u,a,length,rise){
  const origin=s.at(u),tipPoint=tip(origin,a,length,rise)
  const width=min(.023,s.t.r*(.02+.47*(1-u)**.81))
  return twigLine(s,origin,tipPoint,width)
}

// Sample the same bent centreline that was swept for the wood. Each
// lateral has its own attachment, even in a dense cluster at the tip.
function twigLine(s,p,q,width){
  const mid=twig(s,p,q,width)
  return (i,t)=>i?mid.clone().lerp(q,t):p.clone().lerp(mid,t)
}
function station(axis,u,heading){
  const i=max(0,Math.ceil(u)-1)
  return axis(i,u-i,heading)
}

// Nearby twigs share a local gap in the foliage. This variation is separate
// from the structural seed so adding a leaf cannot move a lower bough.
function fullness(s,p){
  const k=sin(p.x*1.41+p.y*.63+s.phase)*cos(p.z*1.26-p.y*.44)
  return s.density+k*.19
}

// Restrict the length of low growth on uphill banks and beside the trail.
// Higher limbs never need terrain samples.
function floorBelow(p,a,len,margin){
  const x=p.x+cos(a)*len,z=p.z+sin(a)*len
  return elevation(x,z)+(pathDist(x,z)<.81+margin?2.12:.35)+margin*.32
}

// Close up the whorls towards the top, reducing the effects of wind,
// missing limbs and uneven growth. A snapped crown retains its old spread.
function spruce(s){
  const {t:{h,r},at,low,phase,rnd,crown,fir,young,light,wind,leaf}=s
  const spread=min(3.92,.49+.234*h)*(.72+.38*rnd())*s.width
  const broken=s.t.growth?.broken
  const baseLevels=young?5+floor(3*rnd()):min(11,7+floor(h*.18+1.39*rnd()))
  const levels=broken?baseLevels:young?Math.round(5.5+h*.48):baseLevels+2
  const weight=.043+.124*rnd(),sweep=.065+.183*rnd(),taper=.55+.47*rnd()
  const gap=rnd()*turn,scar=rnd()<.48?.46+.56*rnd():0
  const gapLimit=broken?.61:young?0:.32
  let az=phase
  for(let i=0;i<levels;i++){
    const u=i/levels,v=mix(low,broken?.91:1,u)
    const regularity=broken?0:young?.87+.12*u:min(1,.26+u*1.42)
    const upper=broken?0:min(1,max(0,(u-.37)*1.8))
    const available=3+floor(3.15*rnd())
    const n=!broken&&(young||u>.35)?5:available
    const exponent=mix(taper,young?.91:.86,regularity)
    const radius=spread*(1-u*(broken?.67:1))**exponent*mix(.89+.24*rnd(),1,regularity)
    const tier=radius*(broken?1:young?1.07:1+.16*upper)
    az+=.51+2.6*rnd()
    for(let j=0;j<n;j++){
      const a=az+turn*(j+.335+(rnd()-.5)*(.67-.49*regularity))/n
      if(u<gapLimit&&cos(a-gap)>1-.32*scar&&rnd()<.74)continue
      const extent=(broken?.995:1)+(.41-.325*regularity)*(rnd()-.5)
      let ray=tier*extent*(1+(.18+s.bias)*(1-.9*regularity)*cos(a-wind))
      const weightHere=min(1,(v*h-.62)/max(ray,1))
      const sag=weightHere*weight*(1-u)**1.68*(young?.43:1)
      const curve=(rnd()-.5)*(.64-.38*regularity),raise=.011+u*.285+.062*rnd()+upper*.048
      const p=at(v+(.55*rnd()-.22)*(1-low)/levels*(1-.75*regularity))
      const lowBranch=v*h<6.56
      if(lowBranch){
        const ground=max(floorBelow(p,a,.63*ray,.75),floorBelow(p,a+curve*.48,ray*1.14,.86))
        const room=max(.15,p.y-ground)
        ray=min(ray,max(.36*ray,room/max(.2,.315+sag*1.12-.71*raise)))
      }
      const lift=ray*raise
      const q=tip(p,a,.37*ray,lift*.34-ray*(.55*sag+.021))
      const b=tip(q,a+curve,.32*ray,lift*.33-ray*(.44*sag+.025))
      const e=tip(b,a+.61*curve,.25*ray,lift*.33+ray*(.026+.036*rnd()))
      const w=min(.21*r,.008+ray*.014)
      const branch=u<.56?bough(s,[p,q,b,e],[w,.67*w,.34*w,.0038],young?3:lowBranch&&w>.034?5:4,true):
        bough(s,[p,q,e],[w,w*.54,.0031],3)
      const lightHere=light*(.74+.28*u+.17*rnd())
      const c=[.78*lightHere,.962*lightHere,.98*lightHere]
      const count=young||u>=.55?4:(broken?6:5)+floor(rnd()*2.2)
      const offset=sin(3*a+v*13)
      const start=broken?(lowBranch?.56:.35)+.14*offset:(lowBranch?.46:.28)+.11*offset
      for(let k=0;k<count;k++){
        const side=k%2?1:-1,t=(k+.22+.55*rnd())/count
        const base=t<.36?branch(0,start+(1-start)*t/.36):
          u>=.56?branch(1,(t-.36)/.64):t<.69?branch(1,(t-.36)/.33):branch(2,(t-.69)/.31)
        const d=a+curve+side*(.81+.47*rnd())*(1-.38*t)
        let len=ray*(.35+.19*rnd())*(1.12-.46*t)
        if(!lowBranch)len*=.893+.315*leaf()
        const relaxed=.195*u-.035-sag*.66-.115*rnd()+.094*t
        // Let older side shoots hang below their supporting bough,
        // keeping the low shoots near the trail almost horizontal.
        const weightOfShoot=(.62+.38*sin(phase+2.7*a+k*3.71))*(1-.64*t)
        const height=base.y-s.t.y
        const clearance=min(1,max(0,young?height-1.18:(height-3.1)*.49))
        const trail=broken?0:clearance*(1-.86*u*u)*(young?.55:1)
        const bendDown=trail*(.115+.63*weightOfShoot)
        const slope=relaxed-bendDown
        if(lowBranch){
          const room=base.y-floorBelow(base,d,len,.55*len)
          len=min(len,max(.24*len,room/(.58-slope)))
        }
        const dy=len*slope
        const bank=rnd(),twist=side*(.18+.41*rnd()),bow=len*(-.014-.039*rnd()+.167*bendDown)
        const roll=side*(bank-.43)*(lowBranch?1.14:1.52)
        const w=len*(.46+.085*rnd())
        const show=lowBranch||k===0||k===count-1||leaf()<fullness(s,base)+.074
        if(show){
          if(young&&height>2.65&&k%2)fir.add('tip',base,d,len,dy,w,bow,roll,c,twist)
          else crown.spray(0,base,d,len,dy,w,bow,roll,c,twist)
        }
        if(u>.77)continue
        const fringe=young||u>.53?1:1+floor(2.19*rnd())
        for(let m=0;m<fringe;m++){
          // Match the three stations of Batch.spray, including its lateral bend.
          const f=(m+.22+.65*rnd())/fringe,bowAt=1-abs(2*f-1)
          const axis=tip(base,d,len*f,dy*f+bow*bowAt)
          const stem=tip(axis,d+PI*.5,bowAt*twist*len*.15,0)
          const l=len*(.38+.49*rnd())*(1.21-.49*u)
          const curtain=trail*(.34+.75*(.5+.5*cos(d*7+phase+k*3.87+m*2.7)))*(1-.44*f)
          const run=l*(.49+.32*rnd()),reach=run*(1-.5*curtain)
          const dip=sweep*(1-u)*weightHere*(1.16-.74*f)
          let drop=run*(dip+.23*(rnd()-.49)-.52*slope)+curtain*l*.79
          const vigor=rnd(),direction=d+side*(.26+rnd())
          if(lowBranch){
            const floorY=floorBelow(stem,direction,reach,.32*l)
            drop=min(drop,max(.05*l,stem.y-floorY-.27*l))
          }
          const bank=(rnd()-.5)*.81,hue=tint(c,.87+.19*rnd())
          const kind=lowBranch&&(!young||height<2.8)?'pendant':'tip'
          if(show)fir.add(kind,stem,direction,reach,-drop,l*(.28+vigor*.11),
            -.034*run,bank,hue,0,f*min(1,hypot(len,dy))*.52)
        }
      }
      const len=ray*(.325+(.17-.115*regularity)*(rnd()-.5))
      crown.spray(0,e,a+curve,len,len*(.088+.27*u),len*.51,.023*len,rnd()-.5,c,curve)
    }
  }
  if(!broken)spruceTop(s,levels,spread,az)
}

// Short shoots between whorls soften the gaps. The two smallest whorls
// and the upright leader scale with this tree's final year of growth.
function spruceTop({t,young,light,phase,at,low,fir},levels,spread,az){
  const last=(1-low)/levels,h=t.h
  const count=young?5:4
  for(let i=0;i<levels-1;i++){
    const u=(i+.49)/levels
    const l=spread*(1-u)**(young?.92:.89)
    const v=mix(low,1,u)
    for(let j=0;j<count;j++){
      const a=phase+i*2.09+j*turn/count+.15*sin(i*1.24+j*4.3)
      const station=v+(.134*sin(a*2.99)+.086*cos(5.1*j))*last
      const origin=at(station)
      const len=l*(.68+.13*sin(3.43*a+phase))*(young?1.06:1)
      const dy=len*(.085+.28*u+.095*cos(1.34*a)-.1*(1-u)**2)
      const k=light*(.65+.24*u+.07*cos(a*6.86))
      if(origin.y-t.y<4.2&&floorBelow(origin,a,len,.61*len)>origin.y-.42*len)continue
      fir.add('tip',origin,a,len,dy,.45*len,-.04*len,.69*cos(a*3.4),[.78*k,.962*k,.98*k],.28*sin(a))
    }
  }
  const crownWidth=spread*levels**-(young?.91:.86)
  for(let i=0;i<7;i++){
    const a=az+i*2.39
    const lower=i<4,u=lower?.53-.012*i:.24-.012*(i-4)
    fir.add('tip',at(1-u*last),a,crownWidth*(lower?.66:.31),h*last*(lower?.22:.13),
      crownWidth*(lower?.29:.12),.002,.38*sin(a),[.84,1.04,.89])
  }
  fir.add('tip',at(1-.38*last),az,.015*last*h,.45*last*h,.085*last*h,0,0,[.89,1.065,.89])
}

// Scots pine keeps lengths of bare, crooked wood between flattened groups
// of foliage. The pale new shoots stand nearly upright above each pad.
function pinePad(s,axis,from,to,a,size,c,sparse){
  const {rnd,crown,pine,leaf}=s,n=sparse?2+floor(1.42*rnd()):4+floor(1.55*rnd())
  const slope=.13+.22*rnd(),tilt=(leaf()-.5)*.68
  const offset=side(leaf)
  for(let i=0;i<n;i++){
    const last=i===n-1,u=last?1:(i+.23+.56*leaf())/n
    const d=a+offset*(i%2?1:-1)*(last?.12+.31*rnd():.57+.89*rnd())
    const p=station(axis,mix(from,to,u),d)
    const len=size*(.723+.673*rnd()),rise=len*(slope+.21*(rnd()-.43))
    const roll=tilt+.83*(rnd()-.43),twist=(rnd()-.5)*.8,bow=-len*.06
    const hue=tint(c,.83+.27*rnd())
    const show=last||i===0||leaf()<fullness(s,p)-.034
    if(show)crown.spray(2,p,d,len,rise,len*(.445+.106*leaf()),bow,roll,hue,twist)
    const tips=sparse?1+floor(1.24*rnd()):2+floor(1.19*rnd())
    for(let j=0;j<tips;j++){
      const t=.39+.56*(j+rnd())/tips,b=1-abs(2*t-1)
      const origin=tip(tip(p,d,len*t,rise*t+bow*b),d+PI*.5,b*twist*len*.15,0)
      const length=len*(.275+.26*rnd())
      const up=j===tips-1
      const width=.33+.13*rnd(),direction=d+(rnd()-.5)*2.8,bank=rnd()*2.9
      if(show)pine.add('tip',origin,direction,length*(up?.39:.89),
        length*(up?.87:.42),width*length,-.06*length,bank,hue,0,t*min(1,hypot(len,rise))*.52)
    }
  }
}

// Young Scots pines have low whorls of crooked branches. Each carries
// an upright tuft at the end and a smaller group on a lateral fork.
function youngPine(s){
  const {t:{h,r},at,low,phase,rnd,light,wind,pine}=s
  const spread=h*(.216+.057*rnd())*s.width
  const maturity=min(1,max(0,(h-4.1)/5.45))
  const levels=5,step=(.94-low)/levels
  const bias=.125+s.bias
  let az=phase
  for(let i=0;i<levels;i++){
    const u=i/levels
    const n=3+floor(1.59*rnd())
    az+=1.46+1.86*rnd()
    const taper=(1-u)**(.525-.26*maturity)
    const radius=spread*taper*(i===0?.73:.97+.08*sin(phase+i))
    for(let j=0;j<n;j++){
      const a=az+(j+.53*rnd())*turn/n
      const v=low+step*(i-.21+.52*rnd())
      const p=at(v)
      const l=radius*(.785+.36*rnd())*(1+bias*cos(a-wind))
      const kink=(rnd()-.5)*1.58
      const rise=l*(-.085+.49*u+.12*u*u+.255*maturity+.418*rnd())+h*.029*sin(a*2.7+phase)
      const q=tip(p,a,l*.34,rise*.23-l*.03)
      const elbow=tip(q,a+kink,l*.36,rise*.27-l*.02)
      const end=tip(elbow,a-.51*kink,l*.29,rise*.5+l*.109)
      const w=min(.38*r,.006+.018*l)
      const limb=bough(s,[p,q,elbow,end],[w,w*.74,w*.39,.0037],4,true)
      const k=light*(.74+.28*u+.17*rnd())
      const c=[.86*k,.947*k,.924*k]
      const extent=.142*l+.105*h*(1-.46*u)
      const d=a+side(rnd)*(.51+.57*rnd())
      const start=limb(0,.71+.28*rnd())
      const fork=tip(start,d,l*(.28+.18*rnd()),l*(.09+.18*rnd()+u*.17))
      const lateral=twigLine(s,start,fork,w*.51)
      pinePad(s,lateral,.32,2,d,extent*.85,c,true)
      pinePad(s,limb,1.26,3,a,extent,c,i===0&&j===0)
    }
  }
  // Keep the terminal shoot above a small whorl of ascending buds.
  for(let i=0;i<4;i++){
    const d=phase+i*2.39
    const axis=leaderShoot(s,.88+.028*i,d,spread*(.135-.034*i),h*(.058-.009*i))
    pinePad(s,axis,.32,2,d,spread*(.2+.102*rnd()),[.82,.94,.88],i<3)
  }
  pine.add('tip',at(.971),phase,h*.004,h*.044,.021*h,0,0,[.84,1.04,.89])
}

function scotsPine(s){
  if(s.young)return youngPine(s)
  const {t:{h,r},at,low,phase,rnd,light,wind}=s
  const spread=min(4.29,h*.31)*(.69+.39*rnd())*s.width
  const n=7+floor(1.99*rnd())
  const flat=.4+.53*rnd(),tilt=.154+.19*rnd()+s.bias
  let a=phase
  for(let i=0;i<n;i++){
    const u=(i+rnd()*.46)/n,v=low+u*(.88-low)
    a+=1.46+1.86*rnd()
    const l=spread*(.77+.34*rnd())*(1+tilt*cos(a-wind))*(1-.41*u**2)
    const rise=(.98-v)*h*(.28+flat*.55+.21*rnd())
    const swerve=side(rnd)*(.26+.69*rnd()),p=at(v)
    const q=tip(p,a,l*.31,rise*(.22+.16*rnd()))
    const b=tip(q,a+swerve*.91,l*.25,rise*(.19+rnd()*.21)-l*.073)
    const e=tip(b,a-.34*swerve,l*.26,rise*.22+.11*l)
    const end=tip(e,a+swerve*.83,l*.16,rise*.18+.081*l)
    const w=min(.152,r*(1-v)*(.69+.38*rnd()))
    const limb=scaffold(s,[p,q,b,e,end],[w,w*.81,w*.57,w*.28,.0045],6)
    const lightHere=light*(.74+.28*u+.17*rnd())
    const c=[.86*lightHere,.947*lightHere,.924*lightHere]
    const branches=3+floor(1.73*rnd())
    for(let j=0;j<branches;j++){
      const d=a+swerve*.38+(j%2?1:-1)*(.59+.93*rnd())
      const start=j===0&&i%2===0?limb(0,.63+.35*rnd()):limb(j<2?1:2,rnd())
      const len=l*(.26+.27*rnd())
      const elbow=tip(start,d,len*.53,len*(rnd()-.44)*.59)
      const edge=tip(elbow,d-.47*swerve,len*.46,len*(.41+.38*rnd()))
      const rib=bough(s,[start,elbow,edge],[w*.42,w*.25,.005],w>.085?4:3)
      const fork=tip(elbow,d+.92*swerve,len*.39,len*.29)
      const lateral=twigLine(s,elbow,fork,w*.17)
      pinePad(s,rib,.41,2,d,.18+.212*l,c,false)
      pinePad(s,lateral,.39,2,d+swerve,.14+.126*l,c,true)
    }
    pinePad(s,limb,1.76,4,a,.26+.223*l,c,false)
  }
  for(let i=0;i<5;i++){
    const d=phase+i*2.39
    const axis=leaderShoot(s,.89+.025*i,d,spread*(.21-.026*i),h*(.049-.006*i))
    pinePad(s,axis,.32,2,d,spread*(.179+.106*rnd()),[.82,.94,.88],i<3)
  }
}

function leafColor(s,u){
  const {t:{type},season,rnd,light}=s
  const k=light*(.77+.24*u+.21*rnd())
  const m=season*(.69+.55*rnd()),birch=type==='briza',beech=type==='buk'
  const green=v=>birch?[.88+.23*v,.91-.12*v,.84-.28*v]:
    beech?[.77+.51*v,.93-.34*v,.88-.27*v]:[.76+.31*v,.856-.22*v,.795-.25*v]
  if(!s.fall)return tint(green(m),k)
  const target=birch?[1.30,1.035,.49]:beech?[1.31,.65,.34]:[1.16,.728,.41]
  const heat=min(1,max(0,s.fall.phase+.48*(m-season)-.21*(1-u)))
  const late=[mix(.74,target[0],heat),mix(.89,target[1],heat),mix(.74,target[2],heat)]
  return tint(s.fall.month===9?[...green(0),...late]:late,k)
}

// Paired ranks along a beech twig tend to fill a shallow layer. Oak
// laterals rise in rounded clumps with a sheltered, drooping underside.
function leaves(s,axis,from,to,a,size,c,n){
  const {t,rnd,crown,leaf}=s,oak=t.type==='dub'
  const layer=rnd()-.44,tilt=(leaf()-.5)*(oak?1.13:.77)
  const scale=oak?(s.young?1.125:1.085):s.young?1.24:1.142
  const offset=side(leaf),density=fullness(s,station(axis,(from+to)*.5))
  for(let i=0;i<n;i++){
    const sign=i%2?offset:-offset,last=i===n-1
    const turn=rnd(),extent=rnd(),slope=rnd(),bank=rnd(),tone=rnd(),curl=rnd()
    if(!last&&leaf()>density-(oak?.11:.045))continue
    const u=last?1:(i+.19+.61*leaf())/n
    const opening=last?.035+turn*.42:.69+.87*turn-.27*u
    const d=a+sign*opening+.11*layer
    const p=station(axis,mix(from,to,u),d)
    const upper=oak?max(0,layer)*.73+.16*u:.153*u-.064
    const len=size*(.67+.55*extent)*(last?(oak?.89:1.01):.88+.21*leaf())*scale
    const width=len*(oak?.562+.195*leaf():.559+.14*leaf())
    let dy=len*(upper+(oak?.41:.48)*layer+(slope-.53)*(oak?.86:.667))
    if(p.y-t.y<5.4&&dy<0)dy=max(dy,min(0,floorBelow(p,d,len,width)-p.y+.57*width))
    const roll=tilt+(bank-.5)*(oak?1.87:.92)
    const bow=len*(oak?.107+.104*leaf():.078+.091*leaf())*(layer<-.27?-.67:1)
    const colour=tint(c,(.79+.29*tone)*(.92+.119*u))
    crown.spray(1,p,d,len,dy,width,bow,roll,colour,sign*(.19+.44*curl),oak?'dub':undefined)
  }
}

// A second stem shares the root collar. Sweep it from inside the trunk
// and sample that same curved wood for the smaller of the two crowns.
function twin(s){
  const {t,at,phase}=s
  // Keep the second leader beside a leaning first stem rather than
  // running it back through the same crown.
  const a=t.growth.angle+(t.growth.lean?1.68:.91*sin(phase))
  const p=at((2.48+.45*cos(phase))/t.h)
  const h=(t.y+t.h-p.y)*(.85+.09*sin(phase*3)),r=t.r*.59
  const reach=1.74+.11*h
  const q=tip(p,a,.33*reach,.2*h)
  const b=tip(q,a+.29,.27*reach,.2*h)
  const m=tip(b,a-.31,.21*reach,.2*h)
  const e=tip(m,a+.16,.15*reach,.2*h)
  const end=tip(e,a,.04*reach,.2*h)
  const axis=bough(s,[p,q,b,m,e,end],[r,.89*r,.72*r,.50*r,.27*r,.005],10)
  const stem={x:p.x,y:p.y,z:p.z,type:t.type,h,r}
  hardwood({...s,t:stem,at:u=>station(axis,u*5),low:.31,young:true,phase:a,wind:a,width:.77,bias:.12})
}

// One rising shoot near the fork and two farther along the branch let
// neighbouring beech fans overlap without hiding the whole limb.
function beechFans(s,limb,a,twist,l,w,c){
  const {rnd}=s
  const start=station(limb,.62+.71*rnd())
  const angle=a-twist*1.35+(rnd()-.5)*.49
  const len=l*(.27+.193*rnd())
  const top=tip(start,angle,len,len*(.46+.47*rnd()))
  const inner=twigLine(s,start,top,w*.21)
  leaves(s,inner,.24,2,angle,.21+l*.25,tint(c,.87+.19*rnd()),6)
  for(const sign of [-1,1]){
    const d=a+sign*(.7+rnd()*.8)
    const base=station(limb,2.4+1.97*rnd(),d)
    const reach=l*(.23+.14*rnd())
    const rise=reach*(.37+.66*rnd())
    const shoot=twigLine(s,base,tip(base,d,reach,rise),w*.14)
    leaves(s,shoot,.15,2,d,.17+l*.24,c,5)
  }
}

// An oak limb divides twice. The heavier inner fork turns back across
// the bend and carries its own crown below the top of the tree.
function oakForks(s,limb,a,twist,l,w,c,u,leader){
  const {rnd,young,t}=s
  const sign=twist<0?-1:1,az=a-sign*(.55+.33*rnd())
  const start=station(limb,.81+.93*rnd())
  const run=l*(.56+.31*rnd())
  const headroom=t.y+t.h-start.y
  const up=min(headroom*.777,max(run*.39,headroom*(.39+.29*rnd()+(leader?.11:0))))
  const knee=tip(start,az,run*.36,up*.39)
  const bend=tip(knee,az+sign*1.03,run*.32,up*.17)
  const peak=tip(bend,az-sign*.53,run*.32,up*.44)
  const boughWidth=w*(leader?.745:.677)
  const axis=bough(s,[start,knee,bend,peak],[boughWidth,boughWidth*.81,boughWidth*.53,.004],young?4:5)
  const size=.16+l*(.212+.059*rnd())
  leaves(s,axis,1.34,3,az,size,c,6)
  for(const side of [-1,1]){
    const d=az+side*(.83+.58*rnd())
    const from=station(axis,.78+.94*rnd())
    const reach=run*(.41+.34*rnd())
    const mid=tip(from,d,reach*.57,reach*(.15+.22*rnd()))
    const end=tip(mid,d-side*.73,reach*.48,reach*(.32+.41*rnd()))
    const branch=bough(s,[from,mid,end],[w*.215,w*.127,.003],3)
    const color=tint(c,.87+.23*rnd())
    leaves(s,branch,.31,2,d-side*.45,size*.91,color,6)
    leaves(s,branch,.21,1.46,d+side*.69,size*.78,color,4)
  }
  // The outer fork gets shorter towards the top, rounding the outline.
  const dir=a+twist*.81
  const base=station(limb,2.77+.82*rnd())
  const reach=l*(.29+.111*rnd())*(1-.49*u*u)
  const elbow=tip(base,dir,reach*.49,reach*.42)
  const top=tip(elbow,a-twist*.5,reach*.53,reach*(.34+.32*rnd()))
  const split=bough(s,[base,elbow,top],[w*.32,w*.213,.003],4)
  leaves(s,split,.42,2,a,l*.231+.16,c,7)
  leaves(s,split,.26,1.66,dir+1.16,l*.252+.11,c,5)
}

function hardwood(s){
  const {t:{type,h,r},at,low,phase,rnd,young,wind}=s
  const oak=type==='dub',dominant=floor(rnd()*(oak?3:2))
  const n=young?5:(s.t.growth?.fork?5:7)+floor(2.28*rnd())
  const scale=oak?(young?1.008:1.218):young?.955:1.101
  const spread=min(oak?4.47:4.08,.42+.294*h)*(.77+.35*rnd())*s.width*scale
  const bias=.11+.23*rnd()+s.bias
  // Separate seeds keep the existing scaffold stable as side shoots grow.
  const buds=random(Math.round(oak?2963*s.t.x-487*s.t.z+3721*phase:5781*s.t.x-581*s.t.z+3911*phase))
  const extra={...s,rnd:buds,leaf:buds}
  let a=phase
  for(let i=0;i<n;i++){
    // A tall side stem competes for the light. The next scaffold can start
    // well above it. Avoid a repeated, symmetric three-way split at the bole.
    const u=(i+.13+.56*rnd())/n,v=low+u*(.91-low)
    const leader=i===dominant||(i>1&&rnd()<(oak?.16:.33))
    a+=1.39+2.35*rnd()
    const profile=oak?.976+.178*sin(PI*u)-.46*u**3:1-.41*u**3
    const l=spread*(.77+.36*rnd())*(1+bias*cos(a-wind))*profile
    const room=h*(1-v)
    const height=leader?h*(.92-v)*(.55+.41*rnd()):min(room,l*(.28+.49*rnd()))
    const rise=oak?min(room*.68,height*(leader?.89:.78)+min(room*.25,l*.54)*(leader?.12:young?.33:.61)):height
    const twist=side(rnd)*(.38+.45*rnd())*(oak?1.27:1)
    const thickness=oak?(leader?.688:.588):leader?.61:.36
    const p=at(v),w=min(.229,r*(1-v)**(oak?.73:.81)*thickness)*(.86+.25*rnd())
    const q=tip(p,a,l*(leader?.215:.263),rise*(.265+.107*rnd())+(oak?.065*l:0))
    const b=tip(q,a+twist,l*.223,rise*(.216+.12*rnd())-(oak?.142:.036)*l)
    const m=tip(b,a-(oak?.78:.06)*twist,l*.194,rise*.212+(oak?.117:.036)*l)
    const e=tip(m,a+twist*.42,l*.18,rise*.13+l*(rnd()-.43)*(oak?.38:.145))
    const end=tip(e,a+twist*(oak?1.14:.51),l*.19,rise*.082+.083*l)
    const widths=oak?[w,w*.944,w*.817,w*.611,w*.343,.004]:[w,w*.81,w*.61,w*.4,w*.205,.004]
    const limb=scaffold(s,[p,q,b,m,e,end],widths,young?4:leader?7:5)
    const count=young?3:4+floor(2*rnd())
    for(let j=0;j<count;j++){
      const side=j%2?1:-1
      const start=j===0&&leader?limb(0,.51+.42*rnd()):limb(j<2?1:j<4?2:3,rnd())
      const d=a+twist*.46+side*(.54+.96*rnd())
      const length=l*(.25+.28*rnd())
      const up=length*(oak?-.16+.89*rnd():.04+.72*rnd())
      const elbow=tip(start,d,length*.49,up*.55+length*(rnd()-.49)*(oak?.45:.17))
      const link=tip(elbow,d+side*.57,length*.28,up*.27)
      const last=tip(link,d-side*(oak?.65:.14),length*.24,up*.23+length*.131)
      const radius=w*(j<2?.337:j<4?.212:.147)*(oak?1.17:1)
      const rib=bough(s,[start,elbow,link,last],[radius,.72*radius,.44*radius,.004],young?3:4)
      const c=leafColor(s,u),size=l*(.19+.166*rnd())+.16
      const fork=tip(elbow,d+side*1.14,length*.51,length*(rnd()-.27)*.73)
      const twigEnd=tip(fork,d+side*.29,length*.19,length*(oak?.241:.146))
      const lateral=bough(s,[elbow,fork,twigEnd],[radius*.44,radius*.21,.003],3)
      leaves(s,rib,1.18,3,d,size,c,4+floor(2*rnd()))
      leaves(s,lateral,.17,2,d+side*.84,size*.91,c,3)
      leaves(s,rib,.08,1,d-side*1.15,size*.77,c,2)
      if(!oak){
        const az=d-side*(.93+.47*buds())
        const base=station(rib,.6+.91*buds(),az)
        const reach=length*(.45+.31*buds()),lift=reach*(.32+.54*buds())
        const twig=twigLine(extra,base,tip(base,az,reach,lift),radius*.28)
        leaves(extra,twig,.14,2,az,size*.91,tint(c,.93+.19*buds()),young?5:4)
      }
    }
    const c=leafColor(s,u)
    leaves(s,limb,3.18,5,a+twist,.22+l*.34,c,5)
    leaves(s,limb,.46,3.09,a-twist*1.52,.24+l*.242,c,3)
    if(oak)oakForks(extra,limb,a,twist,l,w,c,u,leader)
    else beechFans(extra,limb,a,twist,l,w,c)
    if(!young&&(leader||i===0||i===n-2)){
      // Short shoots at a fork interrupt bare poles with a much finer layer
      // of branching. Grow them uphill and outwards from the real crotch.
      const start=limb(0,.27+.36*rnd()),d=a-twist*1.83
      const length=l*(.24+.18*rnd())
      const shoot=tip(start,d,length*.55,length*(.024+.33*rnd()))
      const bud=tip(shoot,d+.83*twist,length*.39,length*.38)
      const off=tip(shoot,d-.97*twist,length*.54,length*.17)
      const rib=bough(s,[start,shoot,bud],[w*.215,w*.115,.003],3)
      const lateral=twigLine(s,shoot,off,w*.081)
      leaves(s,rib,.29,2,d,length*.58,c,3)
      leaves(s,lateral,.53,2,d-twist,length*.48,c,2)
    }
  }
  for(let j=0;j<6;j++){
    const d=a+j*2.39
    const axis=leaderShoot(s,.861+.025*j,d,spread*(.22-.024*j),h*(.059-.006*j))
    leaves(s,axis,.19,2,d,spread*(.23+.151*rnd()),leafColor(s,1),4)
    const base=station(axis,oak?.44+.72*buds():.64+.57*buds())
    const angle=d+(j%2?1:-1)*(oak?.78+.46*buds():.59+.44*buds())
    const reach=spread*(oak?.17+.083*buds():.18+.1*buds())
    const end=tip(base,angle,reach,reach*(oak?.16+.42*buds():.25+.68*buds()))
    const twig=twigLine(extra,base,end,oak?.015:.011)
    leaves(extra,twig,oak?.24:.14,2,angle,spread*.241,leafColor(extra,1),oak?6:4)
  }
}

// Each cutout is a single spray of small leaves. Measure the arch in 3D
// so a long pendant and an outward-growing twig keep the same leaf scale.
function birchSpray(s,base,az,size,extent,pendant,weep,slope,bank,c,curl){
  const {t,leaf,crown}=s
  const growth=.13*min(1,max(0,size-.52))+.87*extent**.59
  const length=(.393+.648*growth)*(pendant?1.138:1.04)
  const full=min(.45,length*(pendant?.50:.59),.197+.148*growth+.071*leaf()+(pendant?0:.042))
  const roll=(bank-.5)*(pendant?1.19:.93)
  const width=max(.18/cos(roll+.5*curl),full)*(pendant?.594:.659)
  const angle=pendant?-(.471+.49*weep+.353*slope):.245-.61*slope
  const run=length*cos(angle)
  let rise=length*sin(angle)
  if(base.y-t.y<5.4&&rise<0){
    const limit=floorBelow(base,az,run,width)+.72*width-base.y
    rise=max(rise,min(0,limit))
  }
  // The distal leaves sag below the tangent of their supporting twig.
  const bow=length*((pendant?.091:.065)+.042*leaf())
  crown.spray(3,base,az,run,rise,width,bow,roll,c,curl)
}

// Ease the two shoulders of a hanging branch into an arc. Attach the
// smaller fork to the rounded shoulder and sample it for every leaf socket.
function birchRib(s,start,elbow,m,tail,w){
  if(elbow.y-s.t.y>6.35)return bough(s,[start,elbow,m,tail],[w*.32,w*.22,w*.14,.003],3)
  const points=[start],radii=[w*.32]
  function shoulder(a,b,c,r0,r1,r2){
    const l=b.clone().lerp(a,.31),r=b.clone().lerp(c,.31)
    points.push(l,l.clone().lerp(r,.5).lerp(b,.5),r)
    radii.push(mix(r1,r0,.31),r1,mix(r1,r2,.31))
  }
  shoulder(start,elbow,m,w*.32,w*.22,w*.14)
  shoulder(elbow,m,tail,w*.22,w*.14,.003)
  points.push(tail);radii.push(.003)
  const axis=bough(s,points,radii,elbow.y-s.t.y<5.6?5:3)
  const stops=[0,.69,1,1.31,1.69,2,2.31,3]
  return (i,t)=>{
    let j=0
    while(stops[j+1]<i+t)j++
    return axis(j,(i+t-stops[j])/(stops[j+1]-stops[j]))
  }
}

// Fill the shoulder of each arch. Low shoots carry individual leaves, so
// keep them sparse and concentrate the overlapping sprays higher up.
function birchFork(s,rib,lateral,d,sign,size,weep,c){
  const buds=s.leaf
  const inner=station(rib,.89+.56*buds())
  const count=inner.y-s.t.y<5.9?(buds()<.6?1:0):3
  for(let i=0;i<count;i++){
    const base=i===0?inner:i===1?station(lateral,1.38+.51*buds()):station(rib,1.7+.48*buds())
    const az=d-sign*(.23+.6*buds())+i*sign*.83
    const hue=tint(c,.87+.225*buds())
    birchSpray(s,base,az,size,.45+.54*buds(),i!==1,weep,buds(),buds(),hue,sign*(.09+.18*buds()))
  }
}

// Stagger short shoots along the inner limb. Above eye level a pair of
// rising twigs bridges the space between neighbouring hanging branches.
function birchInner(s,limb,p,a,l,w,weep,c){
  const buds=s.leaf,count=p.y-s.t.y>4.7?6:2
  for(let k=0;k<count;k++){
    const sign=k%2?-1:1,az=a+sign*(.58+.88*buds())
    const base=station(limb,.61+(k+.6*buds())*2.89/count,az)
    birchSpray(s,base,az,l*.54,.47+.51*buds(),k%3===1,weep,buds(),buds(),tint(c,.86+.18*buds()),sign*.19)
  }
  for(const sign of [-1,1]){
    const az=a+sign*(.77+.65*buds())
    const from=station(limb,1.21+.79*buds(),az)
    if(from.y-s.t.y<5.36)continue
    const reach=l*(.27+.18*buds())
    const end=tip(from,az,reach,(.33+.36*buds())*reach)
    const twig=twigLine(s,from,end,w*.185)
    for(let k=0;k<6;k++){
      const base=station(twig,k===5?2:.4+(k+.74*buds())*.301)
      const d=az+(k%2?1:-1)*(.22+1.09*buds())
      birchSpray(s,base,d,reach,.53+.45*buds(),k===1||k>=4,weep,buds(),buds(),tint(c,.91+.2*buds()),sign*.17)
    }
  }
}

// The last live twigs of silver birch point almost straight down. A slender
// bow of wood supports each little curtain, interspersed with shorter leaves.
function birch(s){
  const {t:{h,r},at,low,phase,rnd,young,wind,leaf}=s
  const spread=min(3.43,h*.249)*(.68+.39*rnd())*s.width
  const n=young?7:9+floor(4.31*rnd())
  const weep=.51+.64*rnd(),bias=.17+.19*rnd()+s.bias
  // Keep the original scaffold and outer curtains stable as inner buds grow.
  const inner={...s,leaf:random(Math.round(2729*s.t.x-131*s.t.z+3965*phase))}
  let a=phase
  for(let i=0;i<n;i++){
    const u=(i+rnd()*.44)/n,v=low+u*(.925-low)
    a+=1.46+1.93*rnd()
    const l=spread*(.79+.31*rnd())*(1+bias*cos(a-wind))*(1-.36*u*u)
    const rise=min(h*(1.012-v),l*(.57+.91*rnd()))
    const swing=side(rnd)*(.21+.55*rnd()),p=at(v)
    const q=tip(p,a,l*.26,rise*.52)
    const b=tip(q,a+swing,l*.31,rise*.32)
    const e=tip(b,a+.46*swing,l*.23,rise*.16)
    const end=tip(e,a,l*.19,-l*.113)
    const w=r*(1-v)*(.26+.34*rnd())
    const limb=scaffold(s,[p,q,b,e,end],[w,w*.76,w*.48,w*.22,.003],young?4:5)
    const count=young?3:4+floor(2.42*rnd())
    for(let j=0;j<count;j++){
      const sign=j%2?1:-1,d=a+sign*(.57+.88*rnd())
      const start=limb(j<2?1:j<4?2:3,rnd())
      const size=.32+l*(.23+.22*rnd()),c=leafColor(s,u)
      const elbow=tip(start,d,size*.47,size*.34)
      const m=tip(elbow,d-sign*.56,size*.45,size*.084)
      const tail=tip(m,d,size*.19,-size*.33)
      const rib=birchRib(s,start,elbow,m,tail,w),fork=rib(0,1)
      const pair=tip(fork,d+sign*.94,size*.57,size*.17)
      const lateral=twigLine(s,fork,pair,w*.145)
      const sprays=young?4:6+floor(rnd()*3)
      const density=fullness(s,m)
      birchFork(inner,rib,lateral,d,sign,size,weep,c)
      // Birch has two visible surfaces from the forest floor. Short shoots
      // catch light above the arch. Its long ends hang outside this layer.
      for(let k=0;k<sprays;k++){
        const turn=rnd(),extent=rnd(),roll=rnd(),tilt=rnd(),colour=rnd()
        const falling=k===2||k===3||k===5||k===7
        if(k>3&&leaf()>density+.152)continue
        const base=k===0?station(rib,.25+.54*leaf()):
          k===1?station(lateral,.31+.64*leaf()):
          k===2?pair:k===3?tail:k===4?station(rib,1.1+.62*leaf()):
          k===5?station(rib,2.1+.64*leaf()):k===6?station(lateral,1.1+.64*leaf()):rib(1,1)
        const swing=(k%2?1:-1)*(.24+1.23*turn)
        const az=d+swing*(falling?.74:1.04)
        birchSpray(s,base,az,size,extent,falling,weep,roll,tilt,
          tint(c,(falling?.816:.89)+.235*colour),swing*(falling?.21:.255))
      }
    }
    const c=leafColor(s,u)
    birchInner(inner,limb,p,a,l,w,weep,c)
    for(let k=0;k<6;k++){
      const extent=rnd(),d=a+2.7*(rnd()-.5)
      const bank=rnd(),curl=rnd()-.5
      const base=station(limb,k===5?4:.26+(k+.6*leaf())*.66,d)
      birchSpray(s,base,d,l*.43,extent,k>=4,weep,leaf(),bank,c,curl*.65)
    }
  }
  for(let j=0;j<7;j++){
    const d=phase+j*2.39
    const axis=leaderShoot(s,.889+.016*j,d,spread*(.21-.02*j),h*(.064-.006*j))
    for(const sign of [-1,1]){
      const extent=rnd(),base=station(axis,sign<0?.39+.65*leaf():2)
      const az=d+sign*(.62+.53*leaf())
      birchSpray(s,base,az,spread*.38,extent,false,weep,leaf()*.59,
        rnd(),leafColor(s,1),(rnd()-.5)*.61)
    }
  }
}

export function canopy(t,wood,crown,fir,pine,at,bottom,phase,rng,bark,season){
  const young=t.h<9.5,road=pathDist(t.x,t.z)
  const spruceTree=t.type==='smrk',conifer=spruceTree||t.type==='borovice'
  const g=t.growth,az=turn*rng(),light=.87+.21*rng()
  const wind=g&&g.edge>.21?g.angle+.42*cos(az):az
  const bias=g?.edge>.21 ? .21*g.edge : 0
  const width=g?(young?.84:t.type==='dub'?1.1:1)-g.dense*(young?.17:.25):1
  const clear=road<min(4.4,.51*t.h)
  const limit=clear?(spruceTree?young?2.54:3.47:2.39):young?1.07:1.75
  const low=max(bottom,min(.61,limit/t.h))
  const leaf=random(Math.round(11983*t.x+317827*t.z+18713*phase))
  const density=.69+.19*leaf()
  const s={t,wood,crown,fir,pine,at,low,phase,rnd:rng,bark,young,light,wind,leaf,density,width,bias,
    season:season*(conifer?0:.32+.86*rng())}
  if(!conifer&&crown.month>=9){
    // Use a separate stream for leaf loss. The same seed must grow the same
    // branches in every month, even when whole sprays are left out.
    const dice=random((t.x*46353+t.z*17284)|0)
    const shift=dice(),birch=t.type==='briza',beech=t.type==='buk'
    const month=crown.month
    const october=.28+.69*shift+(birch?.22:beech?.18:.04)
    s.fall={month,phase:month===11?.81+.16*shift:october}
    if(month===9)s.season*=2 // Evaluate October on the August branches.
    const early=(birch?.27:beech?.12:.082)*(.40+shift)
    const late=birch?.86-.20*shift:beech?.72-.19*shift:.82-.18*shift
    const shed=month===11?late:month===10?early:early*.5
    s.crown={spray(...args){if(dice()>shed)crown.spray(...args)}}
  }
  deadwood(s)
  if(spruceTree)spruce(s)
  else if(conifer)scotsPine(s)
  else if(t.type==='briza')birch(s)
  else hardwood(s)
  if(g?.fork)twin(s)
}
