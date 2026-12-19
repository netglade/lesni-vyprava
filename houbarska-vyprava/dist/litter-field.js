import {opening,glen} from './ecology.js'

// Litter sources in world coordinates. Light leaves drift a little east
// of their parent. Needles accumulate under evergreen crowns year-round,
// with a wider, diffuse skirt where adjoining trees share the same floor.
const {min,max,sin,cos,floor,ceil}=Math
const sources=new WeakMap(),radius=6.5,invRadius2=1/(radius*radius)
export function litterSources(trees){
  if(sources.has(trees))return sources.get(trees)
  const list=trees.map(({x,z,r,h,type},index)=>{
    const slot=type==='smrk'?1:type==='borovice'?2:0
    const age=min(1,(h??14)/14),a=.39*sin(.55*x-.38*z)+.92
    const drift=slot?.42+.52*age:.87
    const reach=slot?.94+6.6*r+1.54*age:.77+5.23*r
    const breadth=slot?.83+.13*cos(x*2.7+z*1.7):1
    // Each mature crown contributes roughly one quarter at its centre.
    // Nearby crowns count independently, unlike the saturating litter mask.
    const influence=.24*(.52+.28*age+.2*min(1,r/.29))
    const bounds=max(radius,reach+r*drift)
    const species=type==='briza'?0:type==='dub'?1:-1
    return {tx:x,tz:z,type,index,species,influence,bounds,x:x+drift*r*cos(a),z:z+drift*r*sin(a),reach,slot,
      dx:cos(a)/reach,dz:sin(a)/reach,stretch:1/(breadth*breadth),
      strength:slot?.63+.37*age:type==='briza'?.71:1}
  })
  sources.set(trees,list)
  return list
}

// Both the vertex grid and the loose 3D needles use the same footprint.
// Combine overlapping deposits without hard rings at individual tree bases.
export function deposit(s,x,z){
  const u=x-s.x,v=z-s.z
  const forward=s.dx*u+s.dz*v,side=s.dx*v-s.dz*u
  const f=1-forward*forward-side*side*s.stretch
  return f>0?f*f*(3-2*f)*s.strength:0
}
export function litterAtPoint(list,x,z,out){
  out[0]=out[1]=out[2]=0
  for(const s of list){
    const value=deposit(s,x,z),k=s.slot
    out[k]+=(1-out[k])*value
  }
  return out
}

export function canopyContribution(s,x,z){
  const u=x-s.tx,v=z-s.tz
  const w=max(0,1-(u*u+v*v)*invRadius2)
  return s.influence*w*w
}

// Three litter channels plus one byte for the wider stand. The soft
// 6.5 m footprint crosses both crown and mesh boundaries.
export function forestFloor(trees,X,Z,n){
  const stride=n+1,step=20/n,field=new Float32Array(3*stride*stride)
  const density=new Float32Array(stride*stride),mix=new Float32Array(density.length*2)
  for(const s of litterSources(trees)){
    const x=s.tx-X,z=s.tz-Z,r=s.bounds
    if(x< -r||z< -r||x>20+r||z>20+r)continue
    const a=max(0,ceil((x-r)/step)),b=min(n,floor((x+r)/step))
    const c=max(0,ceil((z-r)/step)),d=min(n,floor((z+r)/step))
    for(let j=c;j<=d;j++)for(let i=a;i<=b;i++){
      const k=j*stride+i,index=3*k+s.slot
      const u=X+i*step,v=Z+j*step
      const crown=canopyContribution(s,u,v)
      density[k]+=crown
      if(s.species>=0)mix[2*k+s.species]+=crown
      field[index]+=(1-field[index])*deposit(s,u,v)
    }
  }
  const bedding=k=>[field[3*k],field[3*k+1],field[3*k+2]]
  const stand=bedding.stand=new Uint8Array(density.length)
  // Two crown weights and two topographic gradients share one byte per
  // channel. Fade isolated crowns into open ground as density drops.
  const grove=bedding.grove=new Uint8Array(4*density.length)
  for(let i=0;i<density.length;i++){
    const scale=255/max(.28,density[i]),x=X+i%stride*step,z=Z+floor(i/stride)*step
    stand[i]=min(255,Math.round(density[i]*255))
    grove[4*i]=Math.round(scale*mix[2*i])
    grove[4*i+1]=Math.round(scale*mix[2*i+1])
    grove[4*i+2]=Math.round(255*opening(x,z))
    grove[4*i+3]=Math.round(255*glen(x,z))
  }
  return bedding
}

// Group once for the streamed top layer, grass and moss. Sharing cells
// keeps a local query independent of the total number of forest trees.
export const cellSize=3
const grids=new WeakMap()
export function litterCells(trees){
  if(grids.has(trees))return grids.get(trees)
  const cells=new Map()
  for(const s of litterSources(trees)){
    const r=s.bounds
    for(let i=floor((s.tx-r)/cellSize);i<=floor((s.tx+r)/cellSize);i++){
      for(let j=floor((s.tz-r)/cellSize);j<=floor((s.tz+r)/cellSize);j++){
        const key=i+256*j
        if(!cells.has(key))cells.set(key,{x:i*cellSize,z:j*cellSize,trees:[],overstory:[]})
        const cell=cells.get(key)
        cell.overstory.push(s)
        if(s.x+s.reach>=cell.x&&s.x-s.reach<=cell.x+cellSize&&
           s.z+s.reach>=cell.z&&s.z-s.reach<=cell.z+cellSize)cell.trees.push(s)
      }
    }
  }
  grids.set(trees,cells)
  return cells
}

// Use the same neighbouring treetops to place near-camera sprouts.
export function floorSample(trees,x,z,out=[0,0,0,0]){
  const cell=litterCells(trees).get(floor(x/cellSize)+256*floor(z/cellSize))
  if(!cell){out.fill(0);return out}
  litterAtPoint(cell.trees,x,z,out)
  let density=0
  for(const s of cell.overstory)density+=canopyContribution(s,x,z)
  out[3]=min(1,density)
  return out
}

export function needleCover(trees){
  const grid=litterCells(trees),out=[0,0,0]
  return (x,z)=>{
    const cell=grid.get(floor(x/cellSize)+256*floor(z/cellSize))
    if(!cell)return 0
    const [,f,p]=litterAtPoint(cell.trees,x,z,out)
    return f+p-f*p
  }
}
