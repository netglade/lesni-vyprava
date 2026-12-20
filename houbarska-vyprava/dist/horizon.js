import {Vector3} from './vendor/three.module.min.js'
import {area,elevation,pathDist,radius} from './ecology.js'

const {cos,sin,PI,floor,sqrt,min,max}=Math,tau=PI*2
const near=radius+11,far=122
const kinds=['smrk','borovice','buk','briza','dub']
const bark={
  smrk:[.98,.96,.93],borovice:[1.19,.99,.86],briza:[2.94,.97,.94],
  buk:[1.11,1.19,1.17],dub:[1.05,1.01,.99]
}

// Beyond the walkable boundary, distance to the nearest possible observer
// sets a permanent detail budget. No model or material changes as one walks.
function distantSpray(batch,slot,p,a,len,rise,w,roll,c){
  if(slot===0||slot===2)return batch.spray(slot,p,a,len,rise,w,len*(slot===0?-.08:.09),roll,c,.23*sin(a))
  const tile=slot===3?8:slot===1?4:slot
  const u=(tile%4)*.25,v=(3-floor(tile/4))*.25
  const dx=cos(a),dz=sin(a),rx=-dz*w*cos(roll),rz=dx*w*cos(roll),ry=w*sin(roll)
  const k=batch.pos.length/3,shade=c.map(x=>x*.63)
  for(let i=0;i<2;i++)for(let j=-1;j<=1;j+=2){
    batch.point(p.x+dx*len*i+j*rx,p.y+rise*i+j*ry,p.z+dz*len*i+j*rz,0,1,0,
      u+.003+.244*i,v+.125+.122*j,i?c:shade,null,.46*i)
  }
  batch.quad(k,k+2,k+3,k+1)
}

function tree(chunk,x,z,d,type,h,r,season,rnd){
  const {wood,crown}=chunk
  const spruce=type==='smrk',pine=type==='borovice',birch=type==='briza'
  const young=h<8,close=!young&&d<near+11,remote=d>near+28
  const slot=spruce?0:pine?2:birch?3:1
  const y=elevation(x,z),phase=rnd()*tau,vigor=.82+rnd()*.23
  const bendA=rnd()*tau,dx=(rnd()-.5)*h*.122,dz=(rnd()-.5)*h*.122
  const bend=(spruce?.007:.023)*h
  const at=t=>{
    const f=bend*sin(t*PI)
    return new Vector3(x+dx*t+cos(bendA)*f,y+h*t,z+dz*t+sin(bendA)*f)
  }
  const tone=bark[type].slice(),sides=close?8:remote||young?4:6
  tone[0]+=.046*sin(x*3.23+z)
  const rings=close?[-.035,.059,.34,.63,.84,1]:remote||young?[-.067,.55,1]:[-.051,.1,.56,1]
  const base=wood.pos.length/3
  for(let i=0;i<rings.length;i++){
    const t=rings[i],p=at(t),drift=bend*PI*cos(t*PI)
    const sx=(dx+cos(bendA)*drift)/h,sz=(dz+sin(bendA)*drift)/h
    const w=i?r*max(.028,(1-t)**.74):r*(close?1.46:1.15)
    for(let j=0;j<=sides;j++){
      const a=phase+j*tau/sides,nx=cos(a),nz=sin(a)
      const ny=.85*r/h-sx*nx-sz*nz,scale=1/sqrt(1+ny*ny)
      wood.point(p.x+nx*w,p.y,p.z+nz*w,nx*scale,ny*scale,nz*scale,j/sides,t*h*.58,tone)
      if(i&&j){const q=base+i*(sides+1)+j;wood.quad(q-sides-2,q-1,q,q-sides-1)}
    }
  }

  const spread=min(h*.31,(spruce?2.96:pine?3.51:birch?3.15:4.02)*(.8+.41*rnd()))
  const bottom=young?.1+.21*rnd():spruce?.18+.24*rnd():pine?.48+.18*rnd():.17+.24*rnd()
  const autumn=season*(.36+.66*rnd())
  const palette=colour=>crown.month===9?[...colour(0),...colour(2*autumn)]:colour(autumn)
  const n=close?(spruce?23:16):remote||young?(spruce?10:7):(spruce?15:11)
  const breeze=tau*rnd()
  if(close){
    for(let j=0;j<3;j++){
      const a=phase+j*2.39,b=at(bottom*(.27+.67*rnd()))
      const l=r*(1.44+1.91*rnd())
      wood.wood(b,new Vector3(b.x+l*cos(a),b.y+l*(rnd()-.56)*.56,b.z+l*sin(a)),r*.056,.003,3,tone,1.04,1.25)
    }
  }
  for(let i=0;i<n;i++){
    const u=(i+.45*rnd())/n,v=bottom+(1-bottom)*u
    const a=phase+i*2.4+.46*rnd()
    const radial=spruce?(.16+.96*(1-u)**.75):(.67+.38*sin(PI*u))
    const ray=spread*radial*(.86+.25*rnd()+.082*cos(a-breeze))
    const base=at(v),slope=spruce?.29*u-.115:pine?.35:.24+.41*rnd()
    const rise=min(h*(1.04-v),ray*slope)
    const end=new Vector3(base.x+.68*ray*cos(a),base.y+rise*.78,base.z+.68*ray*sin(a))
    const width=spruce?min(.042,ray*.018):.014+r*(1-v)*.36
    wood.wood(base,end,width,.005,3,tone,1.21,1.21+ray*.45)
    const light=vigor*(.78+.29*u+.19*rnd())
    const color=spruce?[light*.78,light*.95,light*.99]:pine?[light*.84,light*.92,light*.87]:
      palette(a=>[light*(.77+.34*a),light*(.86-.21*a),light*(.81-.17*a)])
    const sprays=close?(spruce?4:5):remote||young?3:4
    for(let j=0;j<sprays;j++){
      const side=j%2?1:-1,t=j/(sprays-1)
      const p=base.clone().lerp(end,(spruce?.14:.43)+(spruce?.86:.57)*t)
      const az=a+side*(1-t)*(.56+.74*rnd())+.25*(rnd()-.5)
      const l=ray*(.49+.32*rnd())*(1.-t*.21)
      const dy=l*(spruce?-.22+u*.36:birch?-.45:pine?.26:.17)+l*(rnd()-.51)*.54
      const roll=side*(.14+1.32*rnd()),w=l*(spruce?.55:.68)
      if(remote||young)distantSpray(crown,slot,p,az,l,dy,w,roll,color)
      else crown.spray(slot,p,az,l,dy,w,l*(spruce?-.07:.142),roll,color,side*.44,type)
    }
  }
  // Slim terminal sprays break the silhouette above the final fork.
  const length=spread*(spruce?.24:.42)
  for(let j=0;j<3;j++){
    const a=phase+2.32*j
    distantSpray(crown,slot,at(.933+j*.025),a,length,h*.049,length*.64,a,
      spruce?[.72,.92,.89]:palette(a=>[.78+a*.27,.88-.13*a,.72]))
  }
}

// A fixed grid keeps the forest edge irregular without stacking trees at the
// join. Shorter natural regeneration grows in little groups in the gaps.
export function horizon(group,world,rnd){
  const cells=new Map(),key=(x,z)=>floor(x/4)+128*floor(z/4)
  const season=max(0,(world.month-8)/3)
  function remember(x,z){
    const id=key(x,z)
    if(!cells.has(id))cells.set(id,[])
    cells.get(id).push({x,z})
  }
  function free(x,z,gap){
    // At the four cardinal points the square terrain ends before the ring.
    if(Math.abs(x)>119.4||Math.abs(z)>119.4)return false
    const id=key(x,z)
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const bin=cells.get(id+i+j*128)
      if(bin)for(const p of bin)if((x-p.x)**2+(z-p.z)**2<gap*gap)return false
    }
    return true
  }
  for(const t of world.trees)if(t.x*t.x+t.z*t.z>(near-4)**2)remember(t.x,t.z)
  const scatter=()=>sqrt(near*near+(far*far-near*near)*rnd())
  let adults=0,young=0
  for(let i=0;i<9800&&adults<1690;i++){
    const a=rnd()*tau,d=scatter(),x=d*cos(a),z=d*sin(a)
    const patch=sin(x*.24+z*.15)*cos(z*.27-.19*x)
    if(!free(x,z,2.38+.83*rnd()+.41*patch)||pathDist(x,z)<1.02)continue
    const type=rnd()<.16?kinds[floor(5*rnd())]:area(x,z)
    const r=(.134+rnd()*.249)*(type==='briza'?.74:1)
    const h=8.9+5.23*rnd()+r*11+1.29*patch+(type==='smrk'?2.1:0)
    tree(group(x,z),x,z,d,type,h,r,season,rnd)
    remember(x,z);adults++
  }
  for(let i=0;i<510&&young<226;i++){
    const a=rnd()*tau,d=near+(far-near)*rnd()**1.95
    const X=d*cos(a),Z=d*sin(a),count=1+floor(3*rnd()),size=2.3+4.4*rnd()
    const local=area(X,Z),type=local==='borovice'&&rnd()<.53?'briza':local
    for(let j=0;j<count&&young<226;j++){
      const x=X+(rnd()-.5)*4.4,z=Z+(rnd()-.5)*4.4,dist=sqrt(x*x+z*z)
      if(dist<near||dist>far||pathDist(x,z)<.87||!free(x,z,1.03))continue
      const h=size*(.72+.41*rnd())
      tree(group(x,z),x,z,dist,type,h,.018*h,season,rnd)
      remember(x,z);young++
    }
  }
}

export {tree as horizonTree}
