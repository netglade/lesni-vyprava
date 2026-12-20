// Each cell has its cut stem on the left. The last three hold individual
// upright leaves. UVs, colour and silhouette are independent of view distance.
const {sin,cos,abs,min,max,sqrt,floor}=Math
const fract=x=>x-floor(x)
const sprays=[
  [0,0,0,10,11], [4,4,5,5,1], [2,2,2,12], [8,9,8,9,3], [6,7]
]
// The origin in a scan is not necessarily halfway up the left edge.
const rootU=[.027,.017,.027,.002,.030,.019,.030,.019,.002,.002,.014,.028,.014]
const stem=[.5,.5,.53,.5,.5,.5,.5,.5,.5,.5,.3,.51,.236]
const gain=[1.11,.82,1.12,1.03,1,1,1,1,1,1,.97,.56,1.43,.98,.69,.84]
const shade=(color,k)=>color.map(c=>c*k)

// Separate little folded leaves at buds on the wood. Their ribs, planes and
// flutter are independent of the larger sprays and share the same draw call.
function bud(batch,tile,p,a,len,angle,roll,tint,idx,flex=0){
  const rows=tile===15?3:2,col=idx%3,row=floor(idx/3)
  const u=(tile%4+col/3)*.25,v=(3-floor(tile/4)+row/rows)*.25
  const ca=cos(a),sa=sin(a),cl=cos(angle),sl=sin(angle)
  const x=ca*cl,y=sl,z=sa*cl
  const k=batch.pos.length/3,half=len*(tile===13?.315+.008*idx:tile===14?.35:.43)
  for(let j=0;j<3;j++){
    const side=j-1,bank=roll-side*(.17+.031*idx)
    const cr=cos(bank),sr=sin(bank)
    const rx=-sa*cr-ca*sl*sr,ry=cl*sr,rz=ca*cr-sa*sl*sr
    const nx=-ca*sl*cr+sa*sr,ny=cl*cr,nz=-sa*sl*cr-ca*sr
    for(let i=0;i<2;i++){
      const span=side*half*(1+.08*side*sin(idx*2.7)+i*.054)
      batch.point(p.x+x*i*len+span*rx,p.y+y*i*len+span*ry,p.z+z*i*len+span*rz,
        nx,ny,nz,u+(.5+side*(tile===13?.395:.483))/12,v+(.017+.968*i)/rows*.25,
        shade(tint,gain[tile]*(.8+.23*i+.06*side)),null,flex+i*.20)
    }
    if(j){const b=k+j*2;batch.quad(b-2,b-1,b+1,b)}
  }
}
// The last dark ribs of a low birch are visible against the sky from below.
// Sweep each as a tapered triangular tube. Every petiole inherits the exact
// position and wind weight of its node, including at a lateral fork.
function birchShoot(batch,base,angle,length,rise,width,bow,roll,color,twist,seed){
  let state=(seed*4294967296)>>>0
  function rnd(){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return state/4294967296
  }
  const span=sqrt(length*length+rise*rise),leafSize=.071+.024*rnd()
  const mainAngle=Math.atan2(rise,length)
  const handed=seed<.5?-1:1
  function grow(p,az,run,lift,arch,n,flex,main){
    const dx=cos(az),dz=sin(az),phase=rnd()*6.28
    const sway=main?twist*span*.15:(rnd()-.5)*.032
    const bank=roll+.38*(rnd()-.5)
    let prev
    for(let i=0;i<=n;i++){
      const t=i/n,b=4*t*(1-t),side=(i%2?1:-1)*handed
      const curl=b*(sway+side*.0032+.009*sin(t*5+phase)),r=run*t
      const point={x:p.x+dx*r-dz*curl,y:p.y+lift*t+arch*b,z:p.z+dz*r+dx*curl}
      const dy=lift+arch*4*(1-2*t),inv=1/sqrt(run*run+dy*dy)
      const w=(main?.0034:.0021)*(1-.56*t)
      const k=batch.pos.length/3,wind=flex+t*(main?.89:.235)
      for(let j=0;j<3;j++){
        const a=phase+j*2.0943951,co=cos(a),si=sin(a)
        const nx=-dz*co-dx*dy*inv*si,ny=run*inv*si,nz=dx*co-dz*dy*inv*si
        batch.point(point.x+nx*w,point.y+ny*w,point.z+nz*w,nx,ny,nz,
          .25+10/3072,10/3072,[.87,.93,.87],null,wind)
        if(i&&j>0)batch.quad(prev+j-1,k+j-1,k+j,prev+j)
      }
      if(i)batch.quad(prev+2,k+2,k,prev)
      prev=k
      if(!i)continue
      if(main&&i>1&&i<n-1&&(i===2||i===5||i===n-2&&n>8)){
        const len=width*(.72+.35*rnd())
        const turn=az+side*(.81+.57*rnd())
        const slope=mainAngle*.58+side*bank*.65-.36+.33*rnd()
        grow(point,turn,len*cos(slope),len*sin(slope),.026,3+floor(3*rnd()),wind,false)
      }
      const pair=rnd()<.36?2:1
      for(let j=0;j<pair;j++){
        const turn=side*(j?-1:1),toward=i===n&&!j?.1:.71+.85*rnd()
        const bankLeaf=bank+turn*(rnd()-.53)*1.61
        const slope=mainAngle*.35-.64+.85*rnd()+turn*bank*.47
        const shadeLeaf=.82+.4*rnd(),tint=shade(color,shadeLeaf)
        if(rnd()<.083)for(let k=0;k<tint.length;k+=3){tint[k]*=1.27;tint[k+1]*=.91}
        bud(batch,13,point,az+turn*toward,leafSize*(.72+.46*rnd()),slope,
          bankLeaf,tint,floor(rnd()*6),wind)
      }
    }
  }
  grow(base,angle,length,rise,bow,6+floor(5*span),0,true)
}

export function spray(batch,slot,base,a,length,rise,width,bow,roll,color,twist,kind){
  const species=kind==='dub'?4:slot,birch=slot===3,hard=slot===1
  const seed=fract(sin(27.27*base.x+19.89*base.y+13.17*base.z+8.29*a+twist)*45367.261)
  // Height is measured on the tree once, never against the camera.
  // On phones the scanned spray stands in for individual folded leaves.
  // The supporting branch and its attachment point stay in the same place.
  if(!batch.compact&&birch&&base.y+min(0,rise)-batch.baseY<4.96+seed*.57){
    return birchShoot(batch,base,a,length,rise,width,bow,roll,color,twist,seed)
  }
  const variants=sprays[species],tile=variants[floor(seed*variants.length)]
  const xf=fract(seed*119.4),flip=xf<.5?-1:1
  const u=(tile%4)*.25,v=(3-floor(tile/4))*.25
  const dx=cos(a),dz=sin(a)
  const depth=hard?.84:birch?1:.93
  const folded=!batch.compact&&(birch||hard&&width>.28||(!hard&&length>.82&&xf<.55))
  const columns=folded?3:2
  // Only the two edges of the sheet dip. The ridge follows the same three
  // stations as the actual branch axis and the hanging sprays in canopy.js.
  const curl=(birch?.12:hard?.17:.21)+.22*fract(seed*43.1)
  const breeze=min(1.,sqrt(length*length+rise*rise))*(birch?1.38:hard?.91:.58)
  const off=(stem[tile]-.5)/.493
  for(let i=0;i<3;i++){
    const t=i*.5,b=4*t*(1-t),r=roll+twist*t
    const x=base.x+dx*length*t-dz*b*twist*length*.15
    const z=base.z+dz*length*t+dx*b*twist*length*.15
    const y=base.y+rise*t+bow*b
    const slope=rise+bow*4*(1-2*t),inv=1/sqrt(length*length+slope*slope)
    const cl=length*inv,sl=slope*inv
    const w=width*depth*(.79+.33*b-.035*t)
    const ax=dx*cl,az=dz*cl
    for(let j=0;j<columns;j++){
      const q=folded&&j===1?off*(1-t):2*j/(columns-1)-1
      const side=q*flip,bank=folded?r-side*curl*(.74+.26*b):r
      const cr=cos(bank),sr=sin(bank)
      const swing=(q-off*(1-t))*flip*w
      const rx=-dz*cr-dx*sl*sr,ry=cl*sr,rz=dx*cr-dz*sl*sr
      const nx=-dx*sl*cr+dz*sr,ny=cl*cr,nz=-dz*sl*cr-dx*sr
      const bend=folded?(q-off*(1-t))*width*.105*(.5-xf)*b:0
      const k=gain[tile]*(.72+.29*t)*(.97+.098*side*sr+.057*fract(seed*73))
      batch.point(x+rx*swing+ax*bend,y+ry*swing+sl*bend,z+rz*swing+az*bend,
        nx,ny,nz,u+.25*(rootU[tile]+(.988-rootU[tile])*t),v+.25*(.5+.493*q),shade(color,k),null,t*breeze)
      if(i&&j){
        const n=batch.pos.length/3-1
        batch.quad(n-columns-1,n-1,n,n-columns)
      }
    }
  }
  if(!batch.compact&&(hard||birch)&&base.y<11&&fract(seed*269)<(birch?.23:.155)){
    const tile=birch?13:species===4?14:15,count=tile===15?9:6
    const size=(birch?.063:species===4?.126:.098)*(.73+.45*xf)
    const turns=birch?3:2
    for(let j=0;j<turns;j++){
      const rot=fract(seed*172.7+j*.618)
      bud(batch,tile,base,a+flip*(1.12+rot+j*2.39),size*(.84+.32*rot),
        (birch?-.63:-.35)+.63*rot,roll+j*.94,color,floor(count*rot))
    }
  }
}
