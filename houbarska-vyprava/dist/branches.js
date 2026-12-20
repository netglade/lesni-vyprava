import {Vector3} from './vendor/three.module.min.js'
import {random,pathDist,elevation} from './ecology.js'

const {PI,sin,cos,min,max,abs,floor,hypot,sqrt,atan2}=Math,turn=PI*2
const vec=(x,y,z)=>new Vector3(x,y,z)
const tip=(p,a,r,h)=>vec(p.x+cos(a)*r,p.y+h,p.z+sin(a)*r)
const lerp=(p,q,t)=>p.clone().lerp(q,t)
const side=rnd=>rnd()<.5?1:-1
const clamp=(x,a,b)=>min(b,max(a,x))
export function stemTaper(t,u){
  // A snapped spruce retains a substantial cross section at the break.
  const cut=t.growth?.broken ? .24*max(0,2*u-1) : 0
  return .021+.979*(1-u+cut)**(t.type==='dub'?.68:.80)
}
const stemRadius=(t,u)=>t.r*stemTaper(t,clamp(u,0,1))

// Below the crown the observer can stand a few centimetres from a knot.
// Sink the edge slightly under the actual bark and let the next rows emerge
// tangent to it. Follow the trunk grain until it folds into the branch.
function lowCollar(s,socket,w,sides,u0,span,v){
  const {wood,bark,t,at}=s,{p,a,phase,skin}=socket
  const dx=cos(a),dz=sin(a),z=(p.y-t.y)/t.h
  const rows=[],normal=vec(),around=vec(),along=vec()
  const profile=[[2.49,-.091],[2.12,.016],[1.68,.112],[1.34,.343],[1.17,.596]]
  for(const [radius,lift] of profile){
    const row=[]
    for(let j=0;j<sides;j++){
      const theta=turn*j/sides,x=sin(theta),down=cos(theta)
      const lobe=1+.057*cos(phase-theta*2)+.04*sin(phase*3+theta*3)
      const u=x*w*radius*lobe
      const extension=1+max(0,down)*(.16+.27*(radius-1.17))
      const height=w*radius*(-down*extension+.077*x*sin(phase))*lobe
      const axis=at(z+height/t.h),wall=at.surface(axis,a,u)
      if(!wall)return false
      const rise=w*lift*(1+.139*down+.085*cos(theta+phase))
      const point=vec(wall.x+dx*rise,axis.y,wall.z+dz*rise)
      // Roll the innermost edge into a plane perpendicular to the twig.
      // A sloping flute must never protrude through the end of a knot.
      if(radius<=1.34){
        const r=skin.distance+rise
        const local=vec(p.x+dx*r-dz*u,axis.y,p.z+dz*r+dx*u)
        point.lerp(local,radius<1.3?.53:.23)
      }
      // Continue across the longitude seam in the same UV chart.
      const U=wall.u-Math.round(wall.u-skin.u)
      row.push({point,wall,U})
    }
    rows.push(row)
  }
  for(let i=0;i<rows.length;i++){
    const row=rows[i]
    for(let j=0;j<=sides;j++){
      const k=j%sides,{point:q,wall,U}=row[k]
      around.subVectors(row[(k+1)%sides].point,row[(k+sides-1)%sides].point)
      along.subVectors(rows[min(rows.length-1,i+1)][k].point,rows[max(0,i-1)][k].point)
      normal.crossVectors(along,around).normalize()
      normal.lerp(wall.normal,[1,.91,.39,.09,0][i]).normalize()
      if(i===rows.length-1){
        const angle=turn*k/sides,tangent=sin(angle)
        normal.lerp(vec(.26*dx-dz*tangent,-cos(angle),.26*dz+dx*tangent),.79).normalize()
      }
      row[k].normal=normal.clone()
      wood.point(q.x,q.y,q.z,normal.x,normal.y,normal.z,U,wall.v,bark,wall.info)
      if(i&&j){
        const index=wood.pos.length/3-1
        wood.quad(index-sides-2,index-1,index,index-sides-1)
      }
    }
  }
  // The change of grain belongs inside the rolled lip. Duplicate the ring,
  // not its faces, to give the outward-facing portion its own UV island.
  for(let j=0;j<=sides;j++){
    const {point:q,normal:n}=rows.at(-1)[j%sides]
    wood.point(q.x,q.y,q.z,n.x,n.y,n.z,u0+span*j/sides,v-.61*w,bark)
  }
  return true
}

// Under the bark, a branch starts inside the annual rings of the trunk.
// Wrap the broad end round the trunk, then narrow to a raised, asymmetric
// collar. The lip is longer below a loaded branch than above it.
function collar(s,socket,w,sides,u0,span,v){
  const {wood,bark,t,at}=s,{p,a,phase}=socket
  const dx=cos(a),dz=sin(a),z=(p.y-t.y)/t.h
  if(socket.skin&&lowCollar(s,socket,w,sides,u0,span,v))return
  const R=stemRadius(t,z),start=wood.pos.length/3,normal=vec()
  for(let i=0;i<2;i++){
    const scale=i?1.32:1.93
    for(let j=0;j<=sides;j++){
      const theta=turn*j/sides,x=sin(theta),down=cos(theta)
      const lobe=1+.09*sin(phase+theta*3)+.069*cos(phase-theta*2)
      const u=x*min(R*.78,w*scale*lobe)
      const extend=1+max(0,down)*(i?.46:.85)
      const height=w*scale*(-down*extend+.115*x*sin(phase))*lobe
      const h=clamp(z+height/t.h,0,1)
      const axis=at(h),r=stemRadius(t,h)
      if(i){
        axis.x=p.x+.43*(axis.x-p.x)
        axis.z=p.z+.43*(axis.z-p.z)
      }
      const wall=sqrt(max(.068*R*R,r*r-u*u))
      const xz=i?wall+w*(.51+.16*down+.097*cos(phase+theta))+.019*R:wall*.824
      const ratio=u/r,forward=i?.53:1,lateral=i?x*.87:ratio
      normal.set(forward*dx-lateral*dz,i?-down*.84:-down*.15,forward*dz+lateral*dx).normalize()
      wood.point(axis.x+dx*xz-dz*u,axis.y,axis.z+dz*xz+dx*u,
        normal.x,normal.y,normal.z,u0+span*j/sides,v-(i?.72:2.08)*w,bark)
      if(i&&j){const k=start+sides+1+j;wood.quad(k-sides-2,k-1,k,k-sides-1)}
    }
  }
}

// A different material belongs only to the exposed end grain. The perimeter
// duplicates the bark's uneven last ring exactly, including missing chips.
export function fracture(s,rim,q,axis,w,phase,sides){
  const {wood}=s,k=wood.pos.length/3,normal=vec()
  const sunk=.065+.19*abs(sin(phase*3.1)),color=[4.1+.083*cos(phase*2.9),1,1]
  const core=q.clone().addScaledVector(axis,-w*sunk)
  for(let j=0;j<=sides;j++){
    const p=rim[j],a=turn*j/sides
    const l=rim[(j+sides-1)%sides],r=rim[(j+1)%sides]
    normal.subVectors(r,l).cross(p.clone().sub(core)).normalize()
    normal.lerp(axis,.38).normalize()
    const uv=.467+.025*sin(phase+3*a)
    wood.point(p.x,p.y,p.z,normal.x,normal.y,normal.z,.5+uv*sin(a),.5+uv*cos(a),color)
  }
  wood.point(core.x,core.y,core.z,axis.x,axis.y,axis.z,.5+.061*sin(phase),.5+.043*cos(phase),color)
  for(let j=0;j+1<sides;j+=2)wood.quad(k+j+2,k+j+1,k+j,k+sides+1)
  if(sides%2)wood.quad(k+sides,k+sides-1,k+sides-1,k+sides+1)
}

// Parallel transport keeps a cross section from spinning round tight bends.
// A gentle oval and longitudinal ridges break up the circular silhouette.
function tube(s,points,radii,sides,socket,broken){
  const {wood,bark}=s,p=points[0],q=points[1],last=points.length-1
  const phase=socket?.phase??(p.x*11+p.z*31)
  const u0=.13+.067*sin(phase),span=min(.79,.014+3.46*radii[0])
  let v=1.38+abs(p.y)*.376
  const base=wood.pos.length/3
  if(socket)collar(s,socket,radii[0],sides,u0,span,v)
  const first=wood.pos.length/3,axis=vec(),down=vec(),across=vec(),normal=vec()
  if(socket)across.set(-sin(socket.a),0,cos(socket.a))
  else across.set(p.z-q.z,0,q.x-p.x).normalize()
  const rim=broken?[]:null
  // The inside bend must be wider than the branch itself. On the very
  // shortest snags keep sections closer to parallel, as on a swollen knot.
  const forward=broken?vec(cos(socket.a),0,sin(socket.a)):null
  const flex=broken?clamp((points[last].distanceTo(p)/radii[0]-1.8)*.29,0,1):1
  for(let i=0;i<=last;i++){
    const a=points[max(0,i-1)],p=points[i],b=points[min(i+1,last)]
    axis.subVectors(b,a).normalize()
    if(broken)axis.lerp(forward,1.-flex*(i===0?.37:1)).normalize()
    if(i===0&&socket?.live)axis.lerp(vec(cos(socket.a),0,sin(socket.a)),.57).normalize()
    down.crossVectors(axis,across).normalize()
    across.crossVectors(down,axis).normalize()
    if(i)v+=a.distanceTo(p)*.59
    const w=radii[i],face=broken&&i===last
    // White papery bark gives way to dark supple young growth.
    const surface=broken?[0,0,1,min(1,i*.58)]:
      s.t.type==='briza'?[0,0,1-clamp((.044-w)/.039,0,1),0]:undefined
    const split=face?min(w,a.distanceTo(p)*.89):0
    const taper=clamp((radii[max(0,i-1)]-radii[min(i+1,last)])/max(.001,a.distanceTo(b)),-.25,.55)
    for(let j=0;j<=sides;j++){
      const theta=turn*j/sides,x=sin(theta),y=cos(theta)
      normal.copy(across).multiplyScalar(x).addScaledVector(down,y)
      const growth=broken?i*.42:i
      const grain=1+.067*cos(2*theta+phase)+.042*sin(3*theta+phase+growth*.72)+.036*cos(theta-phase+growth)
      const r=w*grain*(face?.94+.066*cos(4*theta+phase):1)
      const chip=face?split*(.275*cos(theta+phase)+.108*sin(theta*3-phase)+.22*max(0,sin(theta*2+phase))**7):0
      const X=p.x+r*normal.x+chip*axis.x,Y=p.y+r*normal.y+chip*axis.y,Z=p.z+r*normal.z+chip*axis.z
      if(face)rim.push(vec(X,Y,Z))
      normal.addScaledVector(axis,taper+(i===0&&socket ? .08 : 0)).normalize()
      wood.point(X,Y,Z,normal.x,normal.y,normal.z,u0+span*j/sides,v+chip*.59,bark,surface)
      if((i||socket)&&j){const k=first+i*(sides+1)+j;wood.quad(k-sides-2,k-1,k,k-sides-1)}
    }
  }
  if(broken)fracture(s,rim,points[last],axis,radii[last],phase,sides)
  wood.distant?.branch(base,first,last,sides,radii[0],broken?wood.pos.length/3-1:undefined)
}

// Subdivide long spans with a cubic midpoint. Children use the actual
// tessellated path, so every socket stays on the parent even at an elbow.
export function bough(s,keys,widths,sides,main=false){
  const first=keys[0],second=keys[1]
  let w=widths[0]
  const phase=first.x*3.13-first.z*4.77+second.x*8.15+second.y
  let socket
  if(main&&w>.032){
    const dx=second.x-first.x,dz=second.z-first.z,d=hypot(dx,dz)
    const v=(first.y-s.t.y)/s.t.h,R=stemRadius(s.t,v)
    if(d>R*.54){
      // A primary limb cannot be thicker than its supporting stem.
      if(w>R*.68){
        const scale=R*.68/w
        widths=widths.map(radius=>radius*scale)
        w=widths[0]
      }
      const a=atan2(dz,dx),slope=(second.y-first.y)/d
      const u=clamp(v+R*slope/s.t.h,0,1),p=s.at(u)
      const skin=u*s.t.h<4.65&&w<R*.245&&abs(slope)<.9?s.at.surface?.(p,a):null
      socket={p,a,phase,live:true,skin}
      if(skin)sides=max(10,sides)
      keys=keys.slice()
      const neck=tip(p,a,(skin?.distance??stemRadius(s.t,u))+1.67*w,w*clamp(1.13*slope,-.42,1.66))
      keys[0]=neck
      // Give a steep leader room to bend clear of the collar even when
      // the trunk leans towards the first fork.
      const reach=((second.x-neck.x)*dx+(second.z-neck.z)*dz)/d
      if(reach<w*1.14){
        const q=lerp(second,keys[2],.36)
        const d2=((q.x-neck.x)*dx+(q.z-neck.z)*dz)/d
        keys[1]=tip(q,a,max(0,w*1.13-d2),0)
      }
    }
  }
  const points=[keys[0]],radii=[!main&&w>.012?w*1.17:w],mid=[]
  const thick=w>.07,rough=s.t.type==='dub'?.079:.042
  for(let i=1;i<keys.length;i++){
    const p=keys[i-1],q=keys[i],d=p.distanceTo(q)
    const fineBirch=s.t.type==='briza'&&p.y-s.t.y<6.35
    if(d>(fineBirch?.215:main?(thick?.53:.84):1.16)){
      const a=keys[max(0,i-2)],b=keys[min(i+1,keys.length-1)]
      const left=q.clone().sub(a).normalize(),right=b.clone().sub(p).normalize()
      const bend=fineBirch?.206:.14
      const m=lerp(p,q,.5).addScaledVector(left,d*bend).addScaledVector(right,-d*bend)
      const skew=rough*sin(phase+i*1.73)
      m.x-=(q.z-p.z)*skew;m.z+=(q.x-p.x)*skew
      m.y+=rough*d*(.19+.57*cos(phase+i*2.7))
      points.push(m);mid[i-1]=m
      radii.push((widths[i-1]+widths[i])*(.48+.034*cos(phase+i*2.4)))
    }
    points.push(q);radii.push(widths[i])
  }
  tube(s,points,radii,sides,socket,false)
  return (i,t)=>{
    const m=mid[i]
    if(!m)return lerp(keys[i],keys[i+1],t)
    return t<.5?lerp(keys[i],m,2*t):lerp(m,keys[i+1],2*t-1)
  }
}

// A short lateral with a lifted bud and a small change of heading.
export function twig(s,p,q,r){
  const m=lerp(p,q,.55),length=p.distanceTo(q),a=sin(p.x*11-p.z*51)*.13
  m.x-=a*(q.z-p.z);m.z+=a*(q.x-p.x)
  m.y+=length*(.046+.083*cos(71*q.x-.4*q.z))
  tube(s,[p,m,q],[r,r*.67,min(.0021,r*.48)],3,null,false)
  return m
}

// Fine ramifications are thinner than a centimetre. Crossed, tapering
// strips keep them visible from the side and from directly underneath.
function spur(s,p,a,len,rise,r,width){
  const {wood,bark}=s,dx=cos(a),dz=sin(a)
  const steps=len>.145?4:2
  let joint
  const k=wood.pos.length/3,scale=1/hypot(len,rise)
  for(let i=0;i<=steps;i++){
    const f=i/steps,bow=f*(1-f),offset=width*len*bow*1.22
    const v=tip(p,a,len*f,rise*f+len*.24*bow)
    v.x-=dz*offset;v.z+=dx*offset
    if(i===steps/2)joint=v
    const w=r*(1-.79*f)
    for(let j=0;j<4;j++){
      const side=j%2?1:-1
      const x=j<2?-dz:-dx*rise*scale,y=j<2?0:len*scale,z=j<2?dx:-dz*rise*scale
      const nx=j<2?-dx*rise*scale:dz,ny=j<2?len*scale:0,nz=j<2?-dz*rise*scale:-dx
      wood.point(v.x+w*x*side,v.y+w*y*side,v.z+w*z*side,
        .8*nx+.6*side*x,.8*ny+.6*side*y,.8*nz+.6*side*z,
        .21+(side+1)*.009,1.87+f*len*.58,bark,[0,0,1,.84])
    }
    if(i){
      const n=k+i*4
      wood.quad(n-4,n-3,n+1,n)
      wood.quad(n-2,n-1,n+3,n+2)
    }
  }
  return joint
}

// Catmull-Rom spans keep the original branching points. Child shoots are
// attached to the sampled path, including the slight upswing at the tip.
function dryAxis(s,keys,radii,sides,socket,steps){
  if(steps===1){
    tube(s,keys,radii,sides,socket,true)
    return keys
  }
  const last=keys.length-1,curve=[keys[0]],widths=[radii[0]]
  for(let j=0;j<last;j++){
    const a=keys[j],b=keys[j+1]
    const left=b.clone().sub(keys[max(0,j-1)]).multiplyScalar(j?.48:1)
    const right=keys[min(last,j+2)].clone().sub(a).multiplyScalar(j+1===last?1:.48)
    for(let i=1;i<steps;i++){
      const u=i/steps,t=1-u
      curve.push(lerp(a,b,u*u*(3-2*u)).addScaledVector(left,u*t*t).addScaledVector(right,-u*u*t))
      widths.push(radii[j]*t+radii[j+1]*u)
    }
    curve.push(b);widths.push(radii[j+1])
  }
  tube(s,curve,widths,sides,socket,true)
  return curve
}

// A healed knot, a snapped-off branch and an entire dead whorl share the
// same collar. Only the exposed wood inside the bark gets an end-grain cap.
function snag(s,rnd,v,a,long){
  const {t,at,young}=s,p=at(v)
  const skin=v*t.h<4.65?at.surface?.(p,a):null
  const R=skin?.distance??stemRadius(t,v)
  const spruce=t.type==='smrk',pine=t.type==='borovice'
  const volume=spruce?.82:pine?1:t.type==='briza'?.74:1.26
  const w=min(.071,.23*R,(.008+R*(.057+.081*rnd()))*volume*(long?1.19:1))
  const phase=rnd()*turn,socket={p,a,phase,skin}
  const reach=R+8*w
  const trail=v*t.h<2.1&&pathDist(p.x+cos(a)*reach,p.z+sin(a)*reach)<.83
  const scar=!long&&(rnd()<(spruce?.44:pine?.62:.54)||trail)
  const sides=skin?(w>.037?14:12):young||v*t.h>4.65?6:8
  if(scar){
    socket.scar=true
    const lip=tip(p,a,R+.94*w,.04*w)
    const hollow=tip(lip,a,.18*w,.02*w)
    tube(s,[lip,hollow],[w*.93,w*(.39+.29*rnd())],sides,socket,true)
    return
  }
  const neck=tip(p,a,R+1.43*w,.24*w)
  const turnOut=side(rnd)*(.12+.46*rnd())
  if(!long){
    const l=w*(1.46+6.32*rnd()**1.53)
    const up=(pine?.26:.08)+(rnd()-.48)*.87
    const shoulder=tip(neck,a,.34*l,l*(.14+.27*up))
    const elbow=tip(shoulder,a+turnOut,.38*l,l*(.36*up-.015))
    const end=tip(elbow,a+turnOut*.32,.26*l,l*(.37*up-.094))
    const fractureWidth=w*(.54+.34*rnd())
    // Round off both elbows. Keep the final cross section broad, with a
    // small set-back immediately inside the broken edge.
    const path=[neck,shoulder,elbow,end],radii=[w,.91*w,.836*w,fractureWidth]
    dryAxis(s,path,radii,sides,socket,skin?2:1)
    if(l>.096&&rnd()<.32){
      const d=a-Math.sign(turnOut)*(.89+abs(turnOut)),u=.06+rnd()*.16
      const m=spur(s,shoulder,d,u,(rnd()-.53)*u,w*.206,turnOut*.73)
      if(rnd()<.48)spur(s,m,d+.88,u*.53,u*.28,w*.113,-turnOut)
    }
    return
  }
  let l=(.56+1.67*rnd())*min(1,t.h/12)
  if(v*t.h<3.36&&floorBelow(p,a,l+R)>p.y-.56)l*=.51
  // Dry spruce whorls range from bare, almost straight ribs to an
  // intricate hanging comb. Randomise the habit separately from the
  // placement of the other branches on this tree.
  const detail=random(Math.round(7391*p.x+11323*p.z+12007*phase))
  const bend=detail(),curl=detail(),sag=(spruce?.13:.065)*detail()**2
  const rise=l*((pine?.17:-.036)+.34*(rnd()-.5)-sag)
  const shoulder=tip(neck,a+.12*turnOut,.18*l,(.101*bend-.021)*l+.18*rise)
  const elbow=tip(shoulder,a+turnOut*.66,.23*l,(.052*bend-.026)*l+.23*rise)
  const m=tip(elbow,a-.26*turnOut,.25*l,(.027-.087*bend-.031*curl)*l+.25*rise)
  const b=tip(m,a+.86*turnOut,.21*l,(.022-.09*curl)*l+.21*rise)
  const e=tip(b,a+.43*turnOut,.14*l,(.086*curl-.017)*l+.13*rise)
  const steps=skin?3:2
  const spine=dryAxis(s,[neck,shoulder,elbow,m,b,e],[w,.892*w,.714*w,.537*w,.349*w,.207*w],sides,socket,steps)
  const twigs=spruce?4+floor(3*rnd()):2+floor(3*rnd())
  const lace=spruce?detail()<.61:detail()<.46
  const onSpine=f=>{
    const i=floor(steps*f)
    return lerp(spine[i],spine[i+1],steps*f-i)
  }
  for(let i=0;i<twigs;i++){
    const f=.7+(i+.72*rnd())*4.05/twigs
    const from=onSpine(f)
    const sign=i%2?1:-1,d=a+sign*(.57+.89*rnd())
    const len=l*(.11+.18*rnd())*(1.2-.098*f)*(lace?1.26:.89)
    const lift=len*(.19*f-(spruce?.87:.42)+(rnd()-.5)*.81)
    const width=min(.012,w*(.27-.03*f))
    const joint=spur(s,from,d,len,lift,width,-sign*(.14+.34*rnd()))
    if(rnd()<.65)spur(s,joint,d+sign*.94,len*.54,lift*.53-.043,width*.49,.36*sign)
    if(lace){
      const ext=len*(.34+.48*detail()),down=spruce?-.54-.73*detail():detail()-.36
      const extra=spur(s,joint,d-sign*(.54+.5*detail()),ext,down*ext,width*.51,-.39*sign)
      if(detail()<.48)spur(s,extra,d-.49*sign,ext*.38,ext*(down-.48),width*.27,.21*sign)
    }
  }
  if(lace){
    const count=spruce?4+floor(detail()*5):2+floor(detail()*3)
    for(let i=0;i<count;i++){
      const f=.83+(i+detail()*.85)*3.94/count
      const sign=i%2?1:-1,d=a+sign*(.39+detail()*1.04)
      const len=l*(.083+detail()*.16),width=min(.008,w*(.155-.016*f))
      const fall=spruce?-len*(.33+.85*detail()):len*(detail()-.23)
      const mid=spur(s,onSpine(f),d,len,fall,width,.29*sign)
      if(detail()<.78)spur(s,mid,d-sign*.94,len*.62,fall*.56-.039,width*.51,-.44*sign)
    }
  }
}

function floorBelow(p,a,len){
  const x=p.x+cos(a)*len,z=p.z+sin(a)*len
  return elevation(x,z)+(pathDist(x,z)<1.07?2.16:.38)
}

export function deadwood(s){
  const {t,low,young,phase}=s
  const rnd=random(Math.round(11569*t.x+18433*t.z+183100*phase))
  const spruce=t.type==='smrk',pine=t.type==='borovice'
  const live=low*t.h
  if(live<1.17)return
  const tiers=young?1:spruce||pine?1+floor(2.46*rnd()):1+floor(1.48*rnd())
  let a=phase
  for(let i=0;i<tiers;i++){
    const u=(i+.33+.49*rnd())/tiers,lift=.65+(live-.78)*u
    const old=spruce&&i===tiers-1&&lift>2.12&&rnd()<.74
    const count=young?1+floor(1.53*rnd()):old?4+floor(2.2*rnd()):
      spruce||pine?2+floor(2.44*rnd()):1+floor(1.67*rnd())
    a+=1.36+rnd()*2.9
    for(let j=0;j<count;j++){
      const d=a+(j+.53*rnd())*turn/count
      const h=lift+(.19*rnd()-.071)*(old?1:1.73)
      const long=h>2.12&&!young&&rnd()<(old?.63:pine?.29:.16)
      snag(s,rnd,h/t.h,d,long)
    }
  }
}
