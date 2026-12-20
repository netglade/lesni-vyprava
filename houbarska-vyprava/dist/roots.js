import {Vector3} from './vendor/three.module.min.js'
import {elevation,moisture,pathDist,random} from './ecology.js'

const {sin,cos,hypot,min,max,floor,PI,abs}=Math,tau=2*PI
const vec=(x,y,z)=>new Vector3(x,y,z),lerp=(x,y,t)=>x+(y-x)*t
const clamp=x=>max(0,min(1,x))
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}

// Growth follows the local bank. Hide wood under the soil near a fruiting
// body or another stem, even when the branch re-emerges a little farther on.
export function rhizosphere(world,moss){
  const grid=new Map(),cell=(x,z)=>floor(x/2)+128*floor(z/2)
  function obstacle(p,r){
    const c=cell(p.x,p.z)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const k=c+i+128*j
      if(!grid.has(k))grid.set(k,[])
      grid.get(k).push({p,r})
    }
  }
  for(const f of world.finds)obstacle(f,.174+f.scale*.095)
  for(const r of world.rocks??[])obstacle(r,r.r*.69)
  for(const t of world.trees)obstacle(t,t.r*1.16+.048)
  return {
    add:(p,n,r,c)=>moss.add(p,n,r,c),
    cover(t,x,z,w,exposed=false){
      const d=pathDist(x,z)
      let share=exposed?smooth((d-.18-.62*w)/.21):smooth((d-.23)/.67)
      const list=grid.get(cell(x,z))
      if(list)for(const {p,r} of list){
        if(p===t)continue
        const u=p.x-x,v=p.z-z,limit=w+r+.31
        if(u*u+v*v<limit*limit)share=min(share,smooth((hypot(u,v)-w-r)/.31))
      }
      return share
    }
  }
}

// A tangential cross section of a woody rib. Edges plunge under the duff.
// Off-centre shoulders and split crests keep the cross section from looking
// like a half-cylinder. Upper rows progressively relax to a circular trunk.
const profile=[0,.18,.56,.88,1,.91,.58,.21,0]
const exposure={smrk:1.10,buk:.99,dub:1.03,briza:.68,borovice:.84}
export function rootPlan(tree,seed){
  const rnd=random(seed),{x,z,r,type,h}=tree
  const young=h<9,wet=clamp(moisture(x,z))
  const n=young?3+floor(rnd()*2):4+floor(3*rnd()),parts=young?6:8
  const intervals=Array.from({length:n},()=>.57+.91*rnd())
  const k=tau/intervals.reduce((a,b)=>a+b),start=tau*rnd()
  const age=exposure[type]*(young?.67:1)*(.85+.28*rnd())
  const main=floor(rnd()*n),flutes=[]
  const detail=random(seed^0x2d7123)
  const eroded=clamp(.19+detail()*.76+(type==='smrk'?.113:0))
  const dominant=detail()<.43
  let angle=start
  for(let i=0;i<n;i++){
    const gap=k*intervals[i],prev=k*intervals[(i+n-1)%n]
    const X=cos(angle),Z=sin(angle)
    const bank=tree.y-elevation(x+X*.82,z+Z*.82)
    const vigour=(i===main?1:dominant?.58+.41*detail():.72+.35*detail())*age*(i===main?1.19:i===(main+1)%n?.78+.23*rnd():.42+.69*rnd())*(1+max(-.14,min(.17,bank*.55)))
    const half=min(.67,min(gap,prev)*(.33+.117*rnd()))
    const lean=(rnd()-.5)*.49
    const crest=Array.from({length:parts+1},(_,j)=>{
      const s=j/parts*2-1,index=Math.round(4*s+4)
      return profile[index]*(1+lean*s+.06*sin(j*4.4+angle))
    })
    flutes.push({
      angle,half,vigour,crest,parts,eroded,
      reach:min(2.42,(.28+r*(2.76+2.55*rnd()))*vigour*(i===main?1:.52+.63*eroded)),
      offset:(rnd()-.5)*.45,seed:floor(rnd()*0x7fffffff),wet
    })
    angle+=gap
  }
  if(h>11&&r>.285&&(type==='smrk'||type==='buk')&&pathDist(x,z)>2.35){
    const rng=random(flutes[0].seed^0x36bdfc)
    const f=flutes.reduce((a,b)=>a.vigour>b.vigour?a:b)
    if(rng()<.038+.115*eroded){
      f.arch=.67+.26*rng()
      f.reach=max(1.36,min(1.94,f.reach))
    }
  }
  return flutes
}

// Relative spread at the buttress, crest sharpness, depth of overlying
// soil and likelihood of a visible division on a mature, strong rib.
const habits={
  buk:{spread:1.13,power:1.38,loam:.019,divide:.92},
  dub:{spread:1.18,power:1.72,loam:.015,divide:.82},
  smrk:{spread:1.04,power:1.21,loam:.006,divide:.72},
  borovice:{spread:.96,power:1.51,loam:.023,divide:.53},
  briza:{spread:.97,power:1.63,loam:.024,divide:.42}
}
function dampness(p,n,wet){
  return clamp(.194+.61*wet+.126*n.y-.16*n.z+.127*sin(p.x*3.1-p.z*2.7)+.073*cos(p.x*7.7+p.z*6.5))
}

function pushRib(wood,rows,normals,tex,bark,shade,site,rnd,wet,branch,exposed){
  const m=rows.length-1,parts=rows[0].length-1
  const start=wood.pos.length/3,across=vec(),along=vec(),n=vec(),avg=tex[parts/2]
  let length=0
  for(let i=0;i<=m;i++){
    const row=rows[i],u=i/m,center=row[parts/2],w=row[0].distanceTo(row[parts])*.5
    if(i)length+=center.distanceTo(rows[i-1][parts/2])
    // The trunk can repeat its texture up to three times around a wide
    // bole. Convert arc length back to revolutions before applying that
    // same factor to a root. Chord lengths stretch the steep flanks.
    const arcs=[0]
    for(let j=1;j<=parts;j++)arcs.push(arcs[j-1]+row[j-1].distanceTo(row[j]))
    if(i>0&&i%2===1&&u<.91)shade.shadow(center.x,center.z,w*2.52+.047,.54-.2*u)
    for(let j=0;j<=parts;j++){
      const p=row[j],s=abs(j*2/parts-1)
      const joined=branch&&j===branch.edge&&i>=branch.start&&i<=branch.end
      if(!i)n.copy(normals[j])
      else{
        if(joined){
          const outer=branch.rows[i-branch.start][1]
          across.subVectors(outer,row[j-branch.side]).multiplyScalar(branch.side)
        }else across.subVectors(row[min(j+1,parts)],row[max(j-1,0)])
        along.subVectors(rows[min(m,i+1)][j],rows[max(0,i-1)][j])
        n.crossVectors(across,along).normalize()
      }
      // Unroll each section around the spine. Accumulating the length of
      // each edge independently shears the grain very visibly in bends.
      const turn=smooth(length/.34)
      const dx=(arcs[j]-arcs[parts/2])/(bark.repeat??1)
      const U=lerp(tex[j][0],avg[0]+.91*dx,turn)
      const V=lerp(tex[j][1],avg[1],turn)-.64*length
      const occlusion=.98-(joined?.11:.29)*s**2-.15*u**3
      const damp=dampness(p,n,wet)*(exposed?.34+.66*smooth((pathDist(p.x,p.z)-.4)/.48):1)
      const info=!i?tex[j][2]:[occlusion,damp,0,turn]
      if(joined)branch.seam.push({index:wood.pos.length/3,u:U,v:V})
      wood.point(p.x,p.y,p.z,n.x,n.y,n.z,3+U,V,bark,info)
      if(i&&j){
        const q=start+i*(parts+1)+j
        wood.quad(q-parts-2,q-parts-1,q,q-1)
      }
      if(site&&i>0&&i<m*.84&&j===parts/2&&w>.047&&n.y>.38&&rnd()<damp*.67&&p.y>elevation(p.x,p.z)+.018){
        site.add(p,n,min(.15,w*(.45+.23*rnd())),min(.96,damp))
      }
    }
  }
}

// Enlarge one bank of a rib over four consecutive sections. The shared
// edge rises into a shoulder, then dips below the litter at the crotch.
// A smaller, flatter ridge peels away there, without a separate tube or cap.
function shoulderPatch(tree,rows,angles,f,site,habit){
  const rnd=random(f.seed^0x27ec131),m=rows.length-1,parts=rows[0].length-1
  if(f.arch||m<11||f.vigour<.51||rnd()>habit.divide)return
  const end=max(5,floor(m*(.31+.16*rnd()))),start=end-4
  const turn=angles[end+2]-angles[start+1]
  const side=abs(turn)>.115?(turn>0?-1:1):(rnd()<.5?-1:1)
  const edge=side>0?parts:0,hub=rows[end-2],center=hub[parts/2]
  const height=center.y-elevation(center.x,center.z)
  const width=hypot(center.x-hub[edge].x,center.z-hub[edge].z)
  if(width<.045||height<.022)return
  const radius=min(.084,width*(.33+.21*rnd()),.018+height*.56)
  const run=min(.73,min(f.reach*.48,radius*(6.1+4.4*rnd()))+.065)
  const span=6,rowsOut=[],phase=tau*rnd(),thickness=.54+.42*rnd()
  const crownHeight=min(height*.58,radius*thickness)
  const crest=(s,roll)=>max(0,1-s*s)**1.39*(1+s*roll)
  let clearance=1
  for(let i=start;i<=end;i++){
    const t=(i-start)/(end-start),host=rows[i],p=host[edge]
    const a=lerp(angles[start],angles[end],t)
    const tx=-side*sin(a),tz=side*cos(a),join=sin(PI*t)**1.25
    const base=host[parts/2],h=max(0,base.y-elevation(base.x,base.z))
    const across=radius*(.21+.79*smooth(t))
    const extent=across*2
    clearance=min(clearance,site?.cover(tree,p.x+tx*across,p.z+tz*across,across*1.1)??1)
    // Spread the grain over a convex swell instead of pinching it to the
    // inside of the fork. The centre of the primary stays in place.
    const swell=min(.8*radius,.44*h)*join*clearance
    const lift=swell+(elevation(p.x,p.z)-p.y)*join*clearance
    for(let j=1;j<=parts/2;j++){
      const s=j*2/parts,q=host[parts/2+j*side]
      const shift=radius*.29*join*s*clearance
      q.x+=tx*shift;q.z+=tz*shift
      q.y+=lift*smooth(s)+.27*swell*sin(s*PI)
    }
    const row=[p],rise=p.y-elevation(p.x,p.z)
    for(let j=1;j<=span;j++){
      const v=j/span,prev=rowsOut.at(-1)?.[j]
      let x=p.x+tx*extent*v,z=p.z+tz*extent*v
      if(prev){
        const advance=(x-prev.x)*cos(a)+(z-prev.z)*sin(a)
        const adjust=max(0,.006-advance)
        x+=adjust*cos(a);z+=adjust*sin(a)
      }
      const top=crownHeight*crest(2*v-1,side*.34)*smooth((t-.05)/.64)
      const y=rise*(1-v)**2+top*clearance-.031*v**3-.037*(1-t)**3-.06*v*(1-clearance)
      row.push(vec(x,elevation(x,z)+y,z))
    }
    rowsOut.push(row)
  }

  const split=rowsOut.at(-1)[span/2],steps=7+floor(5*rnd())
  const bend=side*(.35+.37*rnd()),crook=(rnd()-.5)*.49
  const last=.43+.32*rnd(),pocket=f.eroded>.6&&rnd()<.46
  let x=split.x,z=split.z
  for(let i=1;i<=steps;i++){
    const u=i/steps,a=angles[end]+bend*(.41+.59*smooth(u*2.7))+crook*smooth((u-.35)*2)
    x+=cos(a)*run/steps;z+=sin(a)*run/steps
    const w=radius*(1-.82*u**.86)*(1+.115*sin(u*13+phase))
    clearance=min(clearance,site?.cover(tree,x,z,w)??1)
    const bury=.046*smooth((u-last*.3)/last)+.04*u**5
    const dip=pocket?.034*Math.exp(-((u-.36)**2)/.013):0
    const rise=crownHeight*(1-.73*u)*(1+.15*sin(u*11+phase))+.008*sin(u*9)
    const row=[]
    for(let j=0;j<=span;j++){
      const s=2*j/span-1,v=side*s*w*(1+.14*s*sin(phase+u*7))
      const X=x-sin(a)*v,Z=z+cos(a)*v
      const lift=rise*crest(s,.39*sin(phase+5*u))*clearance-.029*s**4-bury-dip-.061*(1-clearance)
      row.push(vec(X,elevation(X,Z)+lift,Z))
    }
    rowsOut.push(row)
  }
  return {start,end,edge,side,rows:rowsOut,seam:[]}
}

// The first column reuses the parent indices, normals and bark coordinates.
// Once the two branches separate, the new section edges are already buried.
function pushShoulder(wood,branch,bark,shade,wet){
  const {rows,side,seam}=branch,span=rows[0].length-1,m=rows.length-1
  const across=vec(),along=vec(),n=vec()
  let prev,U,V
  for(let i=0;i<=m;i++){
    const row=rows[i],mid=row[span/2],shared=seam[i],indices=[]
    if(shared){
      U=shared.u;V=shared.v
      indices.push(shared.index)
    }else{
      V-=mid.distanceTo(rows[i-1][span/2])*.64
      U+=side*.91/(bark.repeat??1)*(rows[i-1][0].distanceTo(rows[i-1][span/2])-row[0].distanceTo(mid))
    }
    if(i%2&&mid.y>elevation(mid.x,mid.z))shade.shadow(mid.x,mid.z,row[0].distanceTo(mid)*2.1+.023,.32)
    let dist=0
    for(let j=0;j<=span;j++){
      if(j)dist+=row[j-1].distanceTo(row[j])
      if(shared&&!j)continue
      const p=row[j]
      across.subVectors(row[min(j+1,span)],row[max(j-1,0)])
      along.subVectors(rows[min(m,i+1)][j],rows[max(i-1,0)][j])
      n.crossVectors(across,along).multiplyScalar(side).normalize()
      const damp=dampness(p,n,wet)
      indices.push(wood.pos.length/3)
      wood.point(p.x,p.y,p.z,n.x,n.y,n.z,3+U+side*.91*dist/(bark.repeat??1),V,bark,[.96-.23*(2*j/span-1)**2,damp,0,1])
    }
    if(prev)for(let j=1;j<=span;j++){
      const a=side>0?j-1:j,b=side>0?j:j-1
      wood.quad(prev[a],prev[b],indices[b],indices[a])
    }
    prev=indices
  }
}

// The arch is a continuation of the trunk surface. Close its underside
// with exactly the exposed edge vertices. The end sections lie below soil.
function underside(wood,rows,start,bark){
  const n=rows[0].length-1,span=n+1
  let prev
  for(let i=0;i<rows.length;i++){
    const a=rows[i][0],b=rows[i][n],across=b.clone().sub(a),w=across.length()*.5
    across.normalize()
    const row=[start+i*span]
    for(let j=1;j<n;j++){
      const u=j/n,t=u*PI,s=sin(t),c=cos(t)
      const p=a.clone().lerp(b,.5-.5*c)
      p.y-=s*w*(.78+.086*sin(i*.78))
      const normal=vec(-c*across.x,-s,-c*across.z).normalize()
      row.push(wood.pos.length/3)
      wood.point(p.x,p.y,p.z,normal.x,normal.y,normal.z,3.8-.51*u,-i*.071,bark,[.69-.26*s,.25,0,1])
    }
    row.push(start+i*span+n)
    if(prev)for(let j=1;j<=n;j++)wood.quad(prev[j],prev[j-1],row[j-1],row[j])
    prev=row
  }
}

export function growRoots(t,wood,flutes,rings,uv,shade,bark,site){
  const row=rings[0],parts=flutes[0].parts,habit=habits[t.type]
  const verge=pathDist(t.x,t.z)
  for(let i=0;i<flutes.length;i++){
    const f=flutes[i],rng=random(f.seed),k=i*(parts+1)
    const socket=row.slice(k,k+parts+1),top=socket[parts/2],tex=uv.slice(k,k+parts+1)
    const {angle,wet}=f,phase=rng()*tau
    // Continue an existing buttress into the eroded bank. It keeps its
    // socket, bark and forks, and still sinks below nearby finds and rocks.
    const exposed=t.h>10&&t.r>.2&&verge<2.12&&f.vigour>.42&&
      pathDist(t.x+cos(angle),t.z+sin(angle))<verge-.48
    const reach=exposed?max(f.reach,verge*1.18):f.reach
    const width=socket[0].distanceTo(socket[parts])*.5
    const high=top.y-elevation(top.x,top.z)
    const steps=exposed?26:f.arch?23:reach>1.2?17:reach>.66?12:7,rows=[socket],az=[angle]
    const turn=exposed?Math.sign(pathDist(t.x-sin(angle)*.1,t.z+cos(angle)*.1)-verge):0
    const bend=(rng()-.5)*1.34,wiggle=.17+.27*rng(),shift=(rng()-.5)*.81
    const lobe=.18+.39*rng(),crook=(rng()-.5)*1.42
    const sink=(lerp(.064,.008,f.eroded)+habit.loam)*(.62+.67*rng())
    const shoulder=clamp(width/reach)*.58,arch=f.arch??0
    const partial=rng()<.53 ? .24+.25*rng() : 0
    const skew=(rng()-.5)*.49,lean=(rng()-.5)*.51,knob=.08+.21*rng()
    const bank=rng()*tau,lip=min(.031,width*.18)*(.48+.65*rng())
    const glimpse=(!arch&&reach>.89&&rng()<.13+.28*f.eroded) ? .48+.21*rng() : 0
    let x=top.x,z=top.z,clear=1
    // More sections at the buttress and at the first fork. Integrate the
    // heading to produce a sinuous taper instead of displacing a straight cone.
    for(let j=1;j<=steps;j++){
      const u=(j/steps)**1.17,d=(u-((j-1)/steps)**1.17)*reach
      const a=angle+bend*u+wiggle*sin(phase+u*7.6)*smooth(u*3.65)+shift*sin(u*PI)
      const kink=crook*(smooth((u-lobe+.125)/.25)-.9*smooth((u-lobe-.112)/.24))
      // A sharp bend beside a broad collar folds back on its inside edge.
      // Limit curvature by the local radius, then let the thinner end turn.
      const limit=min(.31,d*.58/max(.035,width*(1-.76*u)))
      const bankTurn=exposed?smooth((.92-pathDist(x,z))/.56):0
      const heading=exposed?angle+.52*(a+kink-angle)+turn*.72*bankTurn:a+kink
      const dir=az[j-1]+max(-limit,min(limit,heading-az[j-1]))
      x+=cos(dir)*d;z+=sin(dir)*d;az.push(dir)
      const knuckle=Math.exp(-((u-lobe)**2)/.009)
      const spread=1+(habit.spread-1)*sin(PI*smooth(u*1.52))
      let w=width*spread*(1-.88*u**.84)*(.99+.093*cos(11*u+phase)+.047*sin(18*u-phase)+knob*knuckle)+.003
      if(exposed)w=lerp(w,min(w,.035+.059*(1-bankTurn)),smooth(u*4.2))
      const bury=partial?(.025+.17*min(high,.31))*Math.exp(-((u-partial)**2)/.0067):0
      clear=min(clear,site?.cover(t,x,z,w*1.18,exposed)??1)
      const rise=high*(.59*Math.exp(-u*(4.83+shoulder))+.41*(1-u)**1.38)
      const crown=rise*(.96+.11*sin(12*u+phase)+knob*knuckle+.052*sin(23*u-phase))-.047*u**4-bury-sink*smooth((u-.05)*2.59)
      // In an eroded bank, the top of the rib descends in a broad elbow,
      // while the two margins lift clear of the soil and fold underneath.
      const open=arch?clear*smooth(u/.235)*(1-smooth((u-.405)/.30)):0
      const elbow=arch*min(.51,high*.73)*(1-.65*u+.084*sin(phase+u*12)-.07*knuckle)
      const strip=[],warp=skew*sin(6.6*u+phase)+.13*sin(12*u)
      // Let the offsets from the trunk release early enough that the
      // shoulder doesn't fold over itself as the ridge starts to turn.
      const join=(1-smooth(u/.34))*Math.exp(-5.4*u)
      for(let b=0;b<=parts;b++){
        const s=b*2/parts-1
        const L=lerp(s*(1+s*warp),sin(s*PI*.5),open)*w
        const anchor=socket[b],ox=anchor.x-top.x,oz=anchor.z-top.z
        const along=ox*cos(angle)+oz*sin(angle),cross=oz*cos(angle)-ox*sin(angle)
        const delta=lerp(L,cross*w/width,join)
        const X=x-sin(dir)*delta+cos(angle)*along*join
        const Z=z+cos(dir)*delta+sin(angle)*along*join
        const crest=s+(1-s*s)*(.17*sin(phase+9*u)+lean)
        const shape=max(0,1-crest*crest)**(habit.power+.27*sin(12*u+phase))
        const rib=lerp(f.crest[b],shape,smooth(u*4.4))*(1+s*.26*sin(14*u+phase))
        // A bank buries one side first. Occasionally a short worn ridge
        // breaks through the litter again farther along the same root.
        const margin=lip*smooth((u-.1)*3.3)*(1-s*s)*(sin(bank+14*u+2.7*s)+.31*cos(20*u-5*s+phase))
        let ridge=crown*rib+margin
        if(glimpse){
          const patch=(u-glimpse+.042*s)/.105
          ridge=max(ridge,lip*(1.17-.93*patch*patch)-.044*(s-lean)**2)
        }
        if(exposed){
          const d=pathDist(X,Z)
          const knoll=min(.062,w*.76)*(.85+.23*sin(15*u+phase)+.16*sin(32*u+bank))
          const worn=knoll*max(0,1-crest*crest)**.84
          const show=smooth((1.08-d)/.45)*smooth(u*5)
          ridge=lerp(ridge,worn,show)
          ridge=min(ridge,lerp(-.036,.48,smooth((d-.21)/.39)))
        }
        const lift=ridge*clear-lerp(.049,.022,smooth(u*4))*(abs(s)**4)-.044*u**6-.073*(1-clear)
        const loft=open?elbow+cos(PI*s*.5)*w*(.77+.13*sin(14*u+1.6*s)+.17*knuckle)*(1+skew*s):0
        strip.push(vec(X,elevation(X,Z)+lerp(lift,loft,open),Z))
      }
      rows.push(strip)
    }
    const first=wood.pos.length/3,branch=shoulderPatch(t,rows,az,f,site,habit)
    pushRib(wood,rows,f.normals,tex,bark,shade,site,rng,wet,branch,exposed)
    wood.distant?.root(first,steps,parts)
    if(arch)underside(wood,rows,first,bark)
    if(branch)pushShoulder(wood,branch,bark,shade,wet)
  }
}
