import * as T from './vendor/three.module.min.js'

const {min,max,ceil,hypot}=Math

// Cut the actual scan a few millimetres above the triangular floor. The
// resulting broken lines follow roots, hollows and individual twig forks.
// Only the streamed litter cells around the player need these samples.
export function contactTrace({geometry,mat,key,chain},ground){
  const points=[]
  function line(x,z,u,v){
    const n=max(1,ceil(hypot(u-x,v-z)/.012))
    for(let i=0;i<n;i++){
      const t=(i+.5)/n
      points.push(x+t*(u-x),z+t*(v-z))
    }
  }
  if(chain){
    for(let i=1;i<chain.length;i++){
      const a=chain[i-1],b=chain[i]
      line(a.x,a.z,b.x,b.z)
    }
    return new Float32Array(points)
  }
  const pos=geometry.attributes.position,indices=geometry.index.array
  const p=new T.Vector3(),e=new Float32Array(pos.count*3)
  const lift=key==='twig'?.002:.005
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i).applyMatrix4(mat)
    e[3*i]=p.x;e[3*i+1]=p.y-ground(p.x,p.z)-lift;e[3*i+2]=p.z
  }
  for(let i=0;i<indices.length;i+=3){
    let a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
    const above=e[a+1]>0
    if(above===(e[b+1]>0)){
      if(above===(e[c+1]>0))continue
      const t=c;c=a;a=t
    }else if(above===(e[c+1]>0)){
      const t=b;b=a;a=t
    }
    // A is the lone corner on its side of the floor.
    const u=e[a+1]/(e[a+1]-e[b+1]),v=e[a+1]/(e[a+1]-e[c+1])
    line(e[a]+u*(e[b]-e[a]),e[a+2]+u*(e[b+2]-e[a+2]),
         e[a]+v*(e[c]-e[a]),e[a+2]+v*(e[c+2]-e[a+2]))
  }
  return new Float32Array(points)
}

// Rasterize each fixed outline once, in world texels. The moving texture
// only needs clipped copies of these patches. Max at joins keeps dense
// scans from accumulating a black border.
const density=96,size=8*density
export function contactPatch({edge,key,r}){
  if(!edge.length)return null
  const radius=key==='twig'?3:key==='stick'?max(1.7,r*165):key==='block'?5.75:7
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(let i=0;i<edge.length;i+=2){
    const x=edge[i]*density-.5,z=edge[i+1]*density-.5
    left=min(left,x);top=min(top,z);right=max(right,x);bottom=max(bottom,z)
  }
  left=ceil(left-radius);top=ceil(top-radius)
  const width=Math.floor(right+radius)-left+1,height=Math.floor(bottom+radius)-top+1
  const pixels=new Uint8Array(width*height),k=1/(radius*radius)
  for(let p=0;p<edge.length;p+=2){
    const x=edge[p]*density-.5-left,z=edge[p+1]*density-.5-top
    for(let j=ceil(z-radius);j<=z+radius;j++){
      const dz=(z-j)**2
      for(let i=ceil(x-radius);i<=x+radius;i++){
        const w=1-k*(dz+(x-i)**2),n=i+j*width
        if(w>0)pixels[n]=max(pixels[n],255*w*w*w)
      }
    }
  }
  return {left,top,width,height,pixels}
}

export function contactMap(){
  const data=new Uint8Array(size*size)
  const map=new T.DataTexture(data,size,size,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  const centre=new T.Vector2(Infinity,Infinity)
  let dirty=false
  function overlaps({left,top,width,height}){
    const x=left-(centre.x-4)*density,z=top-(centre.y-4)*density
    return x<size&&x+width>0&&z<size&&z+height>0
  }
  return {
    uniforms:{seams:{value:map},seamCentre:{value:centre}},
    changed(patches){if(patches.some(overlaps))dirty=true},
    move(p,tiles){
      const x=Math.round(p.x),z=Math.round(p.z)
      if(!dirty&&centre.x===x&&centre.y===z)return
      dirty=false
      centre.set(x,z);data.fill(0)
      for(const {patches} of tiles)for(const patch of patches){
        if(!overlaps(patch))continue
        const {left,top,width,height,pixels}=patch
        const u=left-(x-4)*density,v=top-(z-4)*density
        const x0=max(0,-u),x1=min(width,size-u),z1=min(height,size-v)
        for(let j=max(0,-v);j<z1;j++){
          const src=j*width,dest=(j+v)*size+u
          for(let i=x0;i<x1;i++)data[dest+i]=max(data[dest+i],pixels[src+i])
        }
      }
      map.needsUpdate=true
    },
    dispose(){map.dispose()}
  }
}
