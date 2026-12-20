import * as T from './vendor/three.module.min.js'
import {terrainSurface,random} from './ecology.js'
import {mossTips} from './moss-tips.js'
import {noise,mossCover} from './light.js'
import {antPath} from './insect-habitats.js'
import {resolution as n,span,fullRadius,fadeRadius,gridSize,mossScale} from './soil-sampling.js'

const {min,max,floor,cos,sin,hypot}=Math
const {smoothstep}=T.MathUtils
const width=n*span,half=(span-1)/2,step=n/6
const wrap=(i,size)=>(i%size+size)%size
const texel=(i,j)=>4*(wrap(j,width)*width+wrap(i,width))
const key=(x,z)=>x+256*z
const reach=Math.SQRT2/6

// Accumulate the actual gaps between buttresses and short drifts on the
// sheltered side of boulders. Keep the original root and rock meshes fixed.
export function soilSites(world){
  const cells=new Map(),banks=[]
  function add(item,r){
    for(let i=floor(item.x-r);i<=floor(item.x+r);i++)for(let j=floor(item.z-r);j<=floor(item.z+r);j++){
      const k=key(i,j)
      if(!cells.has(k))cells.set(k,[])
      cells.get(k).push(item)
    }
  }
  function guard({x,z},r,margin=.13){
    // A coarse triangle can extend into a protected footprint.
    add({x,z,r,margin},r+margin+reach)
  }
  function bank(x,z,a,length,breadth,depth,seed){
    const patch={x,z,a,length,breadth,depth,seed,dx:cos(a),dz:sin(a)}
    add(patch,max(length,breadth)*1.13)
    banks.push(patch)
    return patch
  }
  for(const f of world.finds)guard(f,.176+.039*f.scale,.16)
  for(const t of world.trees)guard(t,t.r*1.12,.105)
  for(const r of world.rocks){
    guard(r,r.r*.86,.081)
    const rng=random(world.seed^Math.round(1009*r.x+73111*r.z)),a=.48+(rng()-.5)*1.39
    const d=r.r+.072
    bank(r.x+cos(a)*d,r.z+sin(a)*d,a+Math.PI*.5,.13+r.r*.84,.098+.067*rng(),.022,Math.floor(rng()*2**32))
  }
  return {
    banks,cells,
    roots(x,z,a,seed){
      const rng=random(seed)
      const length=.28+rng()*.19,breadth=.124+rng()*.147
      return bank(x,z,a,length,breadth,-.021-.012*rng(),seed)
    },
    shelter(sites){
      for(const nest of sites)if(nest.kind==='nest'){
        guard(nest,.58)
        const count=Math.ceil(nest.length/.14)
        for(let i=0;i<=count;i++)guard(antPath(nest,i/count),.155,.08)
      }
    }
  }
}

function relief(x,z,green,trail,sites,pad){
  let amount=smoothstep(trail,.68,1.08),dip=0,drift=0
  if(sites)for(const p of sites){
    const u=x-p.x,v=z-p.z
    if(p.r!==undefined){
      amount=min(amount,smoothstep(hypot(u,v)-pad,p.r,p.r+p.margin))
    }else{
      const a=(u*p.dx+v*p.dz)/p.length
      const curl=p.depth>0?.4*p.length*a*a:0
      const b=(v*p.dx-u*p.dz-curl)/p.breadth
      const d=max(0,1-a*a-b*b)
      if(p.depth<0)dip=max(dip,-p.depth*d*d)
      drift=max(drift,d*(p.depth<0?.69:1))
    }
  }
  const u=.83*x-.56*z,v=.56*x+.83*z
  const broad=noise(u*2.7+7.13,v*3.1)
  const lobe=noise(5.65*x+.84*broad,5.08*z-.72*broad)
  const tip=noise(12.37*u-.62*lobe,10.43*v+.73*broad)
  const broken=.45*broad+.37*lobe+.18*tip
  const moss=green*smoothstep(broken,.285,.655)*(1-smoothstep(dip,.001,.018))
  return {amount,moss,broken,broad,lobe,tip,dip,drift}
}

// R stores only fine relief in half millimetres. G also supplies the
// close-up moss normals without lifting the whole bed a second time.
function stamp(data,i,j,green,needles,trail,sites){
  const k=texel(i,j)
  const {amount,moss,broken,lobe,tip,dip,drift}=relief(i/n,j/n,green,trail,sites,0)
  const bank=needles*drift*(.49+.51*lobe)
  const fold=((broken-.49)*.026+.003*(tip-.5))*(1-.85*green)
  const y=amount*(fold+.021*bank-dip)
  data[k]=Math.round(80+2000*max(-.038,min(.078,y)))
  data[k+1]=Math.round(amount*moss*255)
  data[k+2]=Math.round(amount*min(1,dip*31+max(0,.42-broken))*255)
  data[k+3]=Math.round(amount*bank*255)
}

// Bake once after all tree roots, ant trails and picking sites are known.
// The same triangles remain under the player when a fine tile is recycled.
function mossField(tiles,world,sites,uniforms){
  const size=gridSize,mid=size/2,rgba=new Uint8Array(4*size*size)
  const map=new T.DataTexture(rgba,size,size)
  uniforms.mossGrid={value:map}
  const green=new Uint8Array((size+1)**2)
  const index=(i,j)=>(j+mid)*(size+1)+i+mid
  function bake(){
    const heights=new Uint8Array(green.length)
    for(const {attributes:{position,uv}} of tiles.values()){
      const ox=position.getX(0)*6,oz=position.getZ(0)*6
      for(let j=0;j<=120;j++)for(let i=0;i<=120;i++){
        const u=ox+i,v=oz+j
        if(u*u+v*v>=(mid-1)**2)continue
        const x=u/6,z=v/6,k=index(u,v)
        const cover=mossCover(x,z,world.month,world.trees)
        green[k]=Math.round(cover*255)
        if(!cover)continue
        const near=sites.cells.get(key(floor(x),floor(z)))
        const {amount,moss,broad,lobe,tip}=relief(x,z,cover,uv.getX(j*121+i),near,reach)
        heights[k]=Math.round(255/mossScale*amount*moss*(.039+.017*broad+.009*lobe+.006*tip))
      }
    }
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const k=j*(size+1)+i,t=4*(j*size+i)
      rgba[t]=heights[k];rgba[t+1]=heights[k+1]
      rgba[t+2]=heights[k+size+1];rgba[t+3]=heights[k+size+2]
    }
    map.needsUpdate=true
  }
  function height(x,z){
    const i=floor(6*x),j=floor(6*z),u=6*x-i,v=6*z-j
    if(i< -mid||j< -mid||i>=mid||j>=mid)return 0
    const k=4*((j+mid)*size+i+mid),upper=u+v>1
    const h=rgba[upper?k+3:k]
    return (h+(rgba[k+1]-h)*(upper?1-v:u)+(rgba[k+2]-h)*(upper?1-u:v))*mossScale/255
  }
  return {bake,height,cover:(i,j)=>green[index(i,j)]/255,dispose:()=>map.dispose()}
}

// Split each of the original triangles into 6 × 6 smaller triangles,
// preserving all old vertices and the exact interpolated substrate. Reuse
// a fixed pool of one-metre tiles as the player crosses a grid line.
export function nearSoil(scene,world,sites,uniforms){
  const data=new Uint8Array(4*width*width),map=new T.DataTexture(data,width,width)
  map.wrapS=map.wrapT=T.RepeatWrapping
  const eye=new T.Vector2()
  uniforms.soilMap={value:map};uniforms.soilEye={value:eye}
  const tiles=new Map(),active=new Map(),free=[],base=terrainSurface()
  const field=mossField(tiles,world,sites,uniforms)
  const attributes=[['position',3],['normal',3],['uv',2],['tone',3],['stand',1],['wear',2],['grove',4]]
  // All tiles share the same diagonal, barycentric weights and source
  // offsets. Compute these once rather than rebuilding them along the walk.
  const index=[],samples=[]
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const h=min(5,floor(i/step)),v=min(5,floor(j/step))
    const u=i/step-h,w=j/step-v,far=u+w>1
    const bx=far?1-w:u,bz=far?1-u:w
    samples.push({a:121*v+h,d:far?122:0,o:v*7+h,b0:1-bx-bz,bx,bz})
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=j*(n+1)+i
    index.push(a,a+n+1,a+1,a+1,a+n+1,a+n+2)
  }
  const green=new Float32Array(49)
  function create(mat){
    const g=new T.BufferGeometry()
    for(const [name,size] of attributes){
      const a=new T.BufferAttribute(new Float32Array((n+1)**2*size),size)
      g.setAttribute(name,a.setUsage(T.DynamicDrawUsage))
    }
    g.setIndex(index)
    const m=new T.Mesh(g,mat)
    m.matrixAutoUpdate=false;scene.add(m)
    return m
  }
  function cover(x,z,show){
    const X=floor(x/20),Z=floor(z/20),g=tiles.get(key(X,Z))
    if(!g)return
    const x0=6*(x-20*X),z0=6*(z-20*Z)
    // Each original cell occupies six consecutive indices in the batch.
    // Degenerate triangles cost no fragments and need no second depth pass.
    for(let j=z0;j<z0+6;j++){
      const lo=6*(120*j+x0)
      if(!show)g.index.array.fill(0,lo,lo+36)
      else for(let i=0;i<6;i++){
        const q=(j+1)*121+x0+i+1,k=lo+6*i,a=g.index.array
        a[k]=q;a[k+1]=q-1;a[k+2]=q-121;a[k+3]=q-1;a[k+4]=q-122;a[k+5]=q-121
      }
    }
    // Submit one update for the whole batch. A series of tiny index uploads
    // can repeatedly stall a draw that is still reading the same buffer.
    g.index.needsUpdate=true
    if(!show)return {src:g.attributes,first:z0*121+x0}
  }
  function enter(x,z){
    const from=cover(x,z,false)
    if(!from)return
    const {src,first}=from,m=free.pop()||create(material),g=m.geometry
    active.set(key(x,z),{x,z,m})
    m.visible=true
    const attrs=g.attributes,near=sites.cells.get(key(x,z))
    for(const [name,size] of attributes){
      const out=attrs[name].array,input=src[name].array,scale=src[name].normalized?1/255:1
      for(let k=0;k<samples.length;k++){
        const {a,d,b0,bx,bz}=samples[k],v=first+a
        for(let f=0;f<size;f++)
          out[k*size+f]=scale*(input[(v+d)*size+f]*b0+input[(v+1)*size+f]*bx+input[(v+121)*size+f]*bz)
      }
      attrs[name].needsUpdate=true
    }
    for(let j=0;j<=6;j++)for(let i=0;i<=6;i++)
      green[j*7+i]=field.cover(x*6+i,z*6+j)
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const k=j*(n+1)+i,{o,d,b0,bx,bz}=samples[k]
      const moss=green[d?o+8:o]*b0+green[o+1]*bx+green[o+7]*bz
      const fir=attrs.tone.array[3*k+1],pine=attrs.tone.array[3*k+2]
      stamp(data,x*n+i,z*n+j,moss,fir+pine-fir*pine,attrs.uv.array[2*k],near)
    }
    g.computeBoundingBox();g.boundingBox.expandByScalar(.105)
    g.boundingSphere=g.boundingBox.getBoundingSphere(g.boundingSphere||new T.Sphere())
  }
  const tips=mossTips(scene,uniforms,world.seed)
  const velvet=(u,v)=>data[texel(u,v)+1]/255
  let material,baked=false
  // A disk slides through the wrapping texture without two cells ever
  // sharing a slot. Leave half a tile diagonal plus a three-texel normal
  // border beyond the fade. A step now brings in individual tiles, not rows.
  const radius2=(span/2-.01)**2
  function move({x,z}){
    if(!baked){field.bake();baked=true}
    if(eye.x===x&&eye.y===z&&active.size)return
    eye.set(x,z)
    const X=floor(x),Z=floor(z)
    const distance2=(i,j)=>(i+.5-x)**2+(j+.5-z)**2
    for(const [k,p] of active){
      const d=distance2(p.x,p.z)
      if(d>2.72**2)tips.release(p)
      if(d>radius2){
        cover(p.x,p.z,true);active.delete(k);p.m.visible=false;free.push(p.m)
      }
    }
    let dirty=false
    for(let i=X-half;i<=X+half;i++)for(let j=Z-half;j<=Z+half;j++){
      if(distance2(i,j)>radius2||active.has(key(i,j)))continue
      enter(i,j);dirty=true
    }
    if(dirty)map.needsUpdate=true
    for(const p of active.values()){
      if(!p.tips&&distance2(p.x,p.z)<=2.72**2)tips.grow(p,velvet,height)
    }
  }
  function height(x,z,full=false){
    const ground=base(x,z)+field.height(x,z)
    if(!full&&hypot(x-eye.x,z-eye.y)>=fadeRadius)return ground
    const i=floor(n*x),j=floor(n*z),u=n*x-i,v=n*z-j,far=u+v>1
    const a=far?1-v:u,b=far?1-u:v
    const lift=(u,v)=>(data[texel(u,v)]-80)*.0005*
      (full?1:1-smoothstep(hypot(u/n-eye.x,v/n-eye.y),fullRadius,fadeRadius))
    return ground+(far?lift(i+1,j+1):lift(i,j))*(1-a-b)+lift(i+1,j)*a+lift(i,j+1)*b
  }
  return {
    register(x,z,mesh){
      material=mesh.material;tiles.set(key(x/20,z/20),mesh.geometry)
      mesh.geometry.index.setUsage(T.DynamicDrawUsage)
    },
    cull(frustum){
      for(const {m,tips} of active.values()){
        m.visible=frustum.intersectsBox(m.geometry.boundingBox)
        if(tips)tips.visible=m.visible&&tips.geometry.instanceCount>0
      }
    },
    move,height,dispose(){map.dispose();field.dispose()}
  }
}
