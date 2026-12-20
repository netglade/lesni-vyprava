import {Vector3} from './vendor/three.module.min.js'
import {random,elevation,pathDist} from './ecology.js'
import {rootPlan,growRoots} from './roots.js'
import {canopy} from './canopy.js'
import {stemTaper,fracture} from './branches.js'

const {PI,cos,sin,abs,min,max,floor}=Math,turn=PI*2
const vec=(x,y,z)=>new Vector3(x,y,z)
const mix=(x,y,u)=>x+(y-x)*u

// Intersect a horizontal line with the *rendered* stem, including flutes,
// lean and triangulation. Return the interpolated normal and UV as well.
// Only near-eye sockets need these samples. No collision mesh is retained.
function stemSurface(rows,heights,y){
  const n=rows[0].length-1
  function intersect(a,b,c,ta,tb,tc,axis,dx,dz,side){
    const ya=a.p.y-axis.y,yb=b.p.y-axis.y,yc=c.p.y-axis.y
    const det=(tb-ta)*(yc-ya)-(tc-ta)*(yb-ya)
    if(Math.abs(det)<1e-10)return
    const g=((side-ta)*(yc-ya)+(tc-ta)*ya)/det
    const h=(-(tb-ta)*ya-(side-ta)*(yb-ya))/det
    const f=1-g-h
    if(min(f,g,h)<-1e-6)return
    const x=a.p.x*f+b.p.x*g+c.p.x*h,z=a.p.z*f+b.p.z*g+c.p.z*h
    const distance=(x-axis.x)*dx+(z-axis.z)*dz
    if(distance<=0)return
    const normal=a.n.clone().multiplyScalar(f).addScaledVector(b.n,g).addScaledVector(c.n,h).normalize()
    return {x,z,distance,normal,u:f*a.u+g*b.u+h*c.u,v:f*a.v+g*b.v+h*c.v,
      info:a.info.map((v,i)=>min(1,max(0,v*f+b.info[i]*g+c.info[i]*h)))}
  }
  return (axis,angle,side=0)=>{
    const dx=cos(angle),dz=sin(angle),dy=axis.y-y
    const lateral=q=>(q.p.z-axis.z)*dx-(q.p.x-axis.x)*dz
    for(let i=1;i<rows.length;i++){
      if(heights[i]+.37<dy||heights[i-1]-.37>dy)continue
      const lower=rows[i-1],upper=rows[i]
      for(let j=0;j<n;j++){
        const a=lower[j],b=upper[j],c=upper[j+1],d=lower[j+1]
        if(max(a.p.y,b.p.y,c.p.y,d.p.y)<axis.y||min(a.p.y,b.p.y,c.p.y,d.p.y)>axis.y)continue
        const ta=lateral(a),tb=lateral(b),tc=lateral(c),td=lateral(d)
        if(min(ta,tb,tc,td)>side||max(ta,tb,tc,td)<side)continue
        const hit=intersect(a,b,d,ta,tb,td,axis,dx,dz,side)||intersect(b,c,d,tb,tc,td,axis,dx,dz,side)
        if(hit)return hit
      }
    }
  }
}

// One continuous surface per stem, with the root flares carried up into
// the weight-bearing wood. Both sides of the join share identical samples.
function stemRings(t,at,seed){
  const {x,z,y,r,h,type}=t,rng=random(seed^0x2a790acc),phase=rng()*turn
  const flutes=rootPlan(t,seed),parts=flutes[0].parts
  const sides=flutes.length*(parts+1),angles=[],offset=rng()*.78
  const rough=type==='buk'?.034:type==='briza'?.039:type==='dub'?.082:.057
  const toe=flutes[0].angle-flutes[0].half
  for(const f of flutes){
    f.normals=[]
    for(let i=0;i<=parts;i++)angles.push(f.angle+f.half*(i*2/parts-1))
  }
  const height=[0,r*.42+.058,r*.93+.09,r*1.68+.13,r*2.7+.17]
  const low=max(height[4]+.18,h*.122)
  for(const f of [0,.061,.16,.28,.391,.50,.612,.713,.82,.92,1])height.push(mix(low,h,f))
  // Subdivide the long, near-eye spans only. Preserve every shared
  // sample at the root collar and the exact taper at crown sockets.
  const stations=height.slice()
  for(let i=4;i<stations.length-1&&stations[i]<3.9;i++){
    const a=stations[i],b=stations[i+1]
    if(b-a>.83)height.push(mix(a,b,.47))
  }
  height.sort((a,b)=>a-b)
  const rings=height.map((dy,i)=>{
    const u=min(1,dy/h),center=at(u),ring=[]
    const taper=stemTaper(t,u)
    const twist=(.086*sin(phase+u*5.2)+.052*sin(u*13.7)+u*.126)*min(1,i*.18)
    const spread=[.153,.095,.065,.028,.009,0][min(5,i)]
    const ridges=[.50,.335,.207,.111,.046,.017,0][min(6,i)]
    const inherit=[1,.94,.71,.36,.065,0][min(i,5)]
    for(let j=0;j<sides;j++){
      const l=floor(j/(parts+1)),f=flutes[l],s=j%(parts+1)
      const g=f.crest[s]*f.vigour
      const a=angles[j]+twist+f.offset*.24*f.crest[s]*sin(5.3*u)*min(1,i*.28)
      const grain=rough*(.69*sin(2*a+phase+u*2.41)+.47*sin(3*a-phase+u*4.44)+.26*sin(7*a+phase+u*7.7)+.21*cos(11*a-5*u))
      const fold=rough*min(1,i*.2)*(.15*sin(5*a-phase+dy*1.6)+.13*sin(9*a+dy*.72+phase))
      const girth=r*(taper+spread+g*ridges*(f.arch?1.27:1))*(1+grain+fold+.017*cos(u*18+phase))
      const X=center.x+girth*cos(a),Z=center.z+girth*sin(a)
      const lift=([.68,.37,.14,.026,0][min(4,i)]+(f.arch??0)*[.53,.39,.244,.117,0][min(4,i)])*r*g
      const skirt=i===0?-.049*(1-f.crest[s]):0
      const slope=inherit*(elevation(X,Z)-y)
      const split=t.growth?.broken&&i===height.length-1?r*(.47*sin(3*a+phase)+.84*max(0,cos(7*a))**6):0
      ring.push(vec(X,center.y+lift+slope+skirt+split,Z))
    }
    return ring
  })
  // Guard against a folded collar when a strong rib points up a steep bank.
  for(let i=1;i<6;i++)for(let j=0;j<sides;j++)rings[i][j].y=max(rings[i][j].y,rings[i-1][j].y+.032)
  return {rings,height,flutes,parts,sides,angles,offset,toe,rng,phase}
}

function bole(t,wood,at,bark,seed,shade,site){
  const {x,z,y,r,h}=t,uv=[]
  const {rings,height,flutes,parts,sides,angles,offset,toe,rng,phase}=stemRings(t,at,seed)
  const base=wood.pos.length/3,normal=vec(),across=vec(),along=vec(),wet=flutes[0].wet
  const skin=rings.filter((_,i)=>!i||height[i-1]<5.7).map(()=>[])
  const vLengths=Array.from({length:sides},(_,j)=>(rings[0][j].y-y)*.49)
  for(let i=0;i<rings.length;i++)for(let j=0;j<=sides;j++){
    const l=j%sides,f=flutes[floor(l/(parts+1))],s=l%(parts+1),ring=rings[i],pt=ring[l]
    along.subVectors(rings[min(rings.length-1,i+1)][l],rings[max(0,i-1)][l])
    across.subVectors(ring[(l+1)%sides],ring[(l+sides-1)%sides])
    normal.crossVectors(along,across).normalize()
    const crest=f.crest[s],u=offset+(angles[l]-toe)/turn
    if(i>0&&j<sides)vLengths[l]+=pt.distanceTo(rings[i-1][l])*.64
    const v=vLengths[l]
    const occ=1-(.37-.34*crest)*Math.exp(-height[i]*3.6)
    const humid=min(1,max(0,(.46+.62*wet-.18*normal.z+.12*sin(3*pt.x-1.6*pt.z))*Math.exp(-height[i]*(1.23+.82*(1-wet)))))
    const info=[occ,humid,min(1,height[i]*.39),0]
    if(!i&&j<sides){
      f.normals.push(normal.clone())
      uv.push([u,v,info])
    }
    const U=u+(j===sides?1:0)
    if(i<skin.length)skin[i].push({p:pt,n:normal.clone(),u:U,v,info})
    wood.point(pt.x,pt.y,pt.z,normal.x,normal.y,normal.z,U,v,bark,info)
    if(i&&j){
      const k=base+i*(sides+1)+j
      wood.quad(k-sides-2,k-1,k,k-sides-1)
    }
    if(i<=3&&s===parts/2&&site&&humid>.29&&j<sides&&rng()<humid*.64){
      site.add(pt,normal,min(.134,r*(.19+.23*rng())),min(.92,humid+.1))
    }
  }
  if(t.growth?.broken){
    const rim=rings.at(-1)
    fracture({wood},[...rim,rim[0]],at(1),vec(0,1,0),r*stemTaper(t,1),phase,sides)
  }
  wood.distant?.stem(base,rings.length,sides,parts,t.growth?.broken?wood.pos.length/3-1:undefined)
  // Primary axes above the lower bole follow the chords that were
  // actually triangulated. At a thin treetop the analytic curve could
  // otherwise leave the wood between two stations.
  const stations3d=height.map(dy=>at(dy/h))
  at.attachment=u=>{
    const dy=u*h
    if(dy<=height[4])return at(u)
    let j=5
    while(j<height.length-1&&dy>height[j])j++
    return stations3d[j-1].clone().lerp(stations3d[j],(dy-height[j-1])/(height[j]-height[j-1]))
  }
  at.attachment.surface=stemSurface(skin,height,y)
  growRoots(t,wood,flutes,rings,uv,shade,bark,site)
  return rings
}

function stemAxis(t,rnd){
  const {x,z,y,h,type}=t,spruce=type==='smrk',pine=type==='borovice',birch=type==='briza',oak=type==='dub'
  const seed=(rnd()*4294967296)^Math.round(x*193195+z*718273),rng=random(seed)
  const growth=t.growth,heading=turn*rng(),phase=turn*rng(),angle=turn*rng()
  const az=growth?.lean?growth.angle+.52*sin(heading):heading
  // In the new stands, leave room for the birch leader to turn towards
  // a gap without adding a second full lean to the natural stem angle.
  const birchLean=growth ? .08 : .124
  const lean=h*(spruce?.054:pine?.078:birch?birchLean:.097)*(.28+.75*rng())
  const bow=h*(spruce?.014:oak?.056:pine?.039:.032)*(.34+.68*rng())
  const dx=lean*cos(az),dz=lean*sin(az),X=cos(angle),Z=sin(angle)
  const reach=growth?.lean ? h*(spruce ? .092 : birch ? .05*growth.edge : .133) : 0
  const reachX=reach*cos(az),reachZ=reach*sin(az)
  const at=v=>{
    const f=v*(.47+.53*v),arc=bow*sin(v*PI)*(.6+.32*sin(phase+v*5))
    const wave=bow*v*(oak?.49:pine?.46:.25)*sin(phase+v*11.3)
    const crook=(oak||pine)?bow*.44*Math.max(0,v-.16)*sin(v*18+phase):0
    // Keep the heel over the collision disc. Lean develops above eye level,
    // then the leader starts to straighten as it reaches the opening.
    const u=growth?.lean?max(0,(h*v-1.6)/(h-1.6)):0
    const drift=birch?u*u*(2.5-1.5*u):u*(1.56-.56*u)
    return vec(x+dx*f+X*arc-Z*wave+crook+drift*reachX,y+h*v,z+dz*f+Z*arc+X*wave-crook*.59+drift*reachZ)
  }
  return {at,seed,rng,phase}
}

// Rebuild only the chosen trunk on demand. A vertical slice through each
// ring follows the same lean, root flare and bark ridges as the forest mesh.
export function climbingStem(t,worldSeed){
  const {at,seed}=stemAxis(t,random(worldSeed^Math.imul(t.index+1,74287)))
  const {rings,height}=stemRings(t,at,seed)
  const centres=height.map(h=>at(h/t.h))
  function edge(i,angle){
    const row=rings[i],c=centres[i],dx=cos(angle),dz=sin(angle)
    const side=p=>(p.z-c.z)*dx-(p.x-c.x)*dz
    for(let j=0;j<row.length;j++){
      const a=row[j],b=row[(j+1)%row.length],u=side(a),v=side(b)
      if(u<=0&&v>0)return a.clone().lerp(b,-u/(v-u))
    }
  }
  return (h,angle)=>{
    const y=t.y+h
    let a=edge(0,angle)
    for(let i=1;i<rings.length;i++){
      const b=edge(i,angle)
      if(b.y>=y)return a.lerp(b,(y-a.y)/(b.y-a.y))
      a=b
    }
    return a
  }
}

export function addTree(t,wood,crown,fir,rnd,season,shade,pineTips=fir,site){
  const {x,z,h,type,growth}=t,spruce=type==='smrk',pine=type==='borovice',birch=type==='briza',oak=type==='dub'
  const {at,seed,rng,phase}=stemAxis(t,rnd)
  const bark=birch?[2.94,.97,.94]:pine?[1.14,1.01,.88]:type==='buk'?[1.14,1.12,1.02]:oak?[1.05,1.01,.99]:[.97,.985,.93]
  bark.repeat=max(1,Math.round(turn*t.r/(type==='buk'?1.39:1.04)))
  bark[0]+=.046*sin(x*3.23+z)
  const young=h<9.5,road=pathDist(x,z)
  // Young pines lose their lowest living branches as they grow taller,
  // especially in dense stands. Keep the existing clearance along paths.
  let bottom
  if(spruce)bottom=young?.095+.16*rng():.157+.26*rng()
  else if(pine&&young)bottom=.136+.066*(h-4)+.092*rng()+.077*(growth?.dense??0)
  else if(pine)bottom=.53+.16*rng()
  else bottom=.167+.184*rng()
  if(growth&&!young){
    const {dense,edge}=growth
    bottom+=dense*(pine?.09:oak?.12:.21)-edge*(oak?.11:.056)
    if(growth.fork)bottom=max(.32,bottom)
  }
  if(road<2.8)bottom=max(bottom,min(.59,(spruce?2.95:2.39)/h))
  const rings=bole(t,wood,at,bark,seed,shade,site)
  canopy(t,wood,crown,fir,pineTips,at.attachment,bottom,phase,random(seed^0x67a991),bark,season)
  return rings
}
