import {area,clearing,elevation,glen,moisture,nursery,pathDist,placementScale,radius,random,sign,start} from './ecology.js'
import {footprints} from './groundcover.js'
import {antPath} from './insect-habitats.js'
import {noise} from './light.js'
import {MathUtils} from './vendor/three.module.min.js'

const {cos,sin,hypot,floor,PI}=Math,tau=2*PI

// Radius of the lower whorl, shared by the branches and sleeve contact.
export function coniferRadius(x,z,h,pine=area(x,z)==='borovice'){
  if(pine)return (.22+h*.286)*(.94+.2*sin(x*2+z))
  return Math.min(.39*h,.215+h*.28)*(.97+.095*sin(x*2+z))
}

// Follow the local X axis of each scan. A pocket of disturbed ground runs
// along one flank, with a second, smaller opening near the broken end.
export function windfalls(hosts,seed){
  const gap=footprints(),rand=random(seed^0x625e3)
  for(const {key,x,z,s,mat} of hosts){
    if(key!=='timber'&&key!=='fallen')continue
    const big=key==='timber',span=(big?2.08:1.55)*s
    const e=mat.elements,l=hypot(e[0],e[2]),dx=e[0]/l,dz=e[2]/l
    const side=rand()<.5?1:-1,end=rand()<.5?1:-1
    const offset=rand()*1.3-.65,width=.42+.83*rand()
    for(let i=-8;i<=8;i++){
      const u=i/8,X=x+dx*span*u,Z=z+dz*span*u
      const r=(big?.43:.19)*s+.09
      gap.add(X,Z,r)
      const d=width*Math.exp(-4*(u-offset)**2)*(.72+.42*rand())
      gap.add(X-dz*side*d*.66,Z+dx*side*d*.66,r+d*.64)
    }
    const d=end*(span+.14)
    gap.add(x+dx*d+dz*side*.19,z+dz*d-dx*side*.19,(big?.54:.38)+rand()*.45)
  }
  return gap
}

// One plan for all four layers. No draws from the expedition, trunk,
// insect or grass streams. All coordinates are metres in the fixed world.
export function regrowth(world,hosts,sites){
  const gaps=windfalls(hosts,world.seed),roots=footprints(),caps=footprints()
  const conifers=[],saplings=[],ferns=[],bilberries=[]
  for(const p of [...world.trees,...world.rocks])roots.add(p.x,p.z,p.r)
  for(const p of hosts)if(p.key==='stump'||p.key==='oldoak')roots.add(p.x,p.z,.32*p.s)
  roots.add(sign.x,sign.z,.94)
  // Reserve room for woody stems. Low fronds may reach over a cap,
  // except at the guided pair where the old approach stays open.
  const low=footprints()
  for(const f of world.finds){
    const scale=placementScale(f),space=.32+.14*scale
    caps.add(f.x,f.z,space)
    low.add(f.x,f.z,hypot(f.x-start.x,f.z-start.z)<3?space:.015+.03*scale)
  }
  // Leave the approach to the first caps open, even from a crouch.
  for(const f of world.finds)if(hypot(f.x-start.x,f.z-start.z)<3)for(let i=1;i<=8;i++){
    const x=start.x+(f.x-start.x)*i/8,z=start.z+(f.z-start.z)*i/8
    caps.add(x,z,.19);low.add(x,z,.19)
  }
  for(const nest of sites)if(nest.kind==='nest'){
    roots.add(nest.x,nest.z,.64)
    for(let i=0;i<=48;i++){
      const p=antPath(nest,i/48)
      roots.add(p.x,p.z,.12)
    }
  }
  const reach=radius+16
  function free(x,z,r,margin,guard=low){
    return x*x+z*z<reach*reach&&pathDist(x,z)>=margin&&clearing(x,z)>8.7&&
      !gaps.near(x,z,r)&&!roots.near(x,z,r)&&!guard.near(x,z,r)
  }

  // A taller survivor and seedlings of different ages grow to one side
  // of it. The off-centre fan leaves larger openings between families.
  const young=random(world.seed^0x48901)
  for(let i=0;i<2160;i++){
    const X=(2*young()-1)*reach,Z=(2*young()-1)*reach
    if(X*X+Z*Z>reach*reach||clearing(X,Z)<8.7)continue
    const zone=area(X,Z),fir=zone==='smrk'||zone==='borovice',dense=nursery(X,Z)
    const evergreen=young()<(fir?.57+.17*dense:.16)
    const h=evergreen?1.43+(2.37+dense*1.25)*young():1.02+(1.31+dense*.21)*young()
    const heading=tau*young(),width=1.6+young()*3.8,n=2+floor(young()*5+3*dense)
    const spread=.88+young()*.84
    for(let j=0;j<n;j++){
      const a=heading+(young()-.5)*width,d=j?spread*(.43+1.33*young()):0
      const x=X+d*cos(a),z=Z+d*sin(a),s=h*(j?.28+.6*young()**1.24:1)
      if(hypot(x-start.x,z-start.z)<3.54+.33*s||hypot(x-sign.x,z-sign.z)<1.32+.42*s)continue
      const r=(evergreen?.33:.38)*s
      if(!free(x,z,r,.74+(evergreen?.34:.48)*s,caps))continue
      const family=evergreen?conifers:saplings
      family.push({x,z,s})
      roots.add(x,z,r*.68+.042)
    }
  }

  // Rhizomes advance roughly along a contour. Offshoots branch from the
  // last tuft, rather than filling an ellipse or a strip at uniform density.
  const rand=random(world.seed^0x734dd),shoots=footprints()
  function colony(X,Z,heading,length,draw=rand,bank=false){
    const type=area(X,Z),dark=type==='buk'||type==='dub'
    const wet=moisture(X,Z),ravine=glen(X,Z)
    const fernShare=dark?.87:Math.min(.83,.10+.64*wet+.25*ravine)
    const vigour=.89+.56*draw(),width=.62+.65*draw(),turn=(draw()-.5)*.8
    let x=X,z=Z,a=heading
    for(let i=0;i<length;i++){
      if(i){
        a+=turn+(draw()-.5)*1.13
        const step=.52+.67*draw()
        x+=step*cos(a);z+=step*sin(a)
      }
      const fringe=i===length-1||i===0
      const size=vigour*(fringe?.73:1)*(.87+draw()*.3)
      const fern=bank?i<2:draw()<fernShare
      const n=fern?4+floor(7*draw()):10+floor(12*draw())
      for(let j=0;j<n;j++){
        const angle=tau*draw(),d=width*draw()**.59
        const u=x+d*cos(angle),v=z+d*sin(angle)
        const s=Math.min(fern?1.52:1.62,size*(.62+draw()*.78)*(1-.24*d/width))
        const r=(fern?.39:.22)*s
        if(fern&&(moisture(u,v)<.30||u*u+v*v>(radius+9)**2))continue
        if(!free(u,v,r,.7+.68*r)||shoots.near(u,v,r*.49))continue
        const bed=fern?ferns:bilberries
        bed.push({x:u,z:v,s})
        shoots.add(u,v,r*.49)
      }
    }
  }
  // Fronds beside the stump, then a lower fringe of bilberry. Give these
  // banks first choice of space without changing any other colony's seed.
  const bank=random(world.seed^0x70cef2)
  colony(-2.36,22.07,1.9,4,bank,true)
  colony(.34,21.82,-1.24,4,bank,true)
  colony(2.82,23.22,-1.06,5,bank,true)
  for(let i=0;i<1070;i++){
    const x=(2*rand()-1)*reach,z=(2*rand()-1)*reach
    if(x*x+z*z>reach*reach||clearing(x,z)<8.7)continue
    const dx=elevation(x+1,z)-elevation(x-1,z),dz=elevation(x,z+1)-elevation(x,z-1)
    const a=Math.atan2(dx,-dz)+(rand()<.5?PI:0)+(rand()-.5)*1.3
    colony(x,z,a,3+floor(5*rand()+2*glen(x,z)))
  }
  // Fill the damp floor of the ravine last, respecting existing colonies,
  // windfalls and ant trails. Rosettes taper off at the edges of a clump.
  const frond=random(world.seed^0x7d3af)
  for(let i=0;i<470;i++){
    const X=-50+24*frond(),Z=-40+54*frond()
    const dew=glen(X,Z)*MathUtils.smoothstep(moisture(X,Z),.35,.76)
    if(frond()>dew*(.36+1.23*noise(X*.6,Z*.6)))continue
    const heading=tau*frond()
    for(let j=0;j<6;j++){
      const a=heading+j*2.4,d=j*.21*frond(),x=X+d*cos(a),z=Z+d*sin(a)
      const s=(.85+.65*frond())*(1-.38*d)*(.7+.5*dew),r=.39*s
      if(moisture(x,z)<.30||x*x+z*z>(radius+9)**2)continue
      if(!free(x,z,r,.7+.68*r)||shoots.near(x,z,r*.49))continue
      ferns.push({x,z,s})
      shoots.add(x,z,r*.49)
    }
  }
  // Fill the existing patches after all other plants have claimed their sites.
  // Each original bush can send out one runner. Keep its leaves overlapping
  // its neighbours while leaving room between the stems.
  const runners=random(world.seed^0x592ca),original=bilberries.length
  for(let i=0;i<original;i++){
    const parent=bilberries[i],s=Math.min(1.62,parent.s*(.84+.28*runners()))
    const r=.22*s,heading=tau*runners()
    for(let j=0;j<6;j++){
      const a=heading+j*2.4,d=(.19+.13*runners())*parent.s
      const x=parent.x+d*cos(a),z=parent.z+d*sin(a)
      if(shoots.near(x,z,r*.3)||!free(x,z,r,.7+.68*r))continue
      bilberries.push({x,z,s})
      shoots.add(x,z,r*.3)
      break
    }
  }
  return {conifers,saplings,ferns,bilberries}
}

// Alternate the model variants within each colony. The existing seeds
// still supply the yaw, aspect and seasonal colour of each plant.
export function distribute(variants,plants,make){
  return variants.map((samples,i)=>{
    const rows=[]
    if(!samples.length)return rows
    for(let j=i;j<plants.length;j+=variants.length){
      rows.push(make(samples[rows.length%samples.length],plants[j]))
    }
    return rows
  })
}
