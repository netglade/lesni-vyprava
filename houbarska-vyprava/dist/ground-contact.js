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

// A small moving window, aligned to world texels. Take the maximum at
// joins so a highly tessellated scan cannot accumulate a black outline.
export function contactMap(){
  const density=96,size=8*density,data=new Uint8Array(size*size)
  const map=new T.DataTexture(data,size,size,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  const centre=new T.Vector2(Infinity,Infinity)
  function stamp(x,z,r){
    x=(x-centre.x+4)*density-.5;z=(z-centre.y+4)*density-.5
    const k=1/(r*r)
    for(let j=max(0,ceil(z-r));j<=min(size-1,z+r);j++){
      const dz=(z-j)**2
      for(let i=max(0,ceil(x-r));i<=min(size-1,x+r);i++){
        const w=1-k*(dz+(x-i)**2),n=i+j*size
        if(w>0)data[n]=max(data[n],255*w*w*w)
      }
    }
  }
  return {
    uniforms:{seams:{value:map},seamCentre:{value:centre}},
    move(p,tiles){
      const x=Math.round(p.x),z=Math.round(p.z)
      if(centre.x===x&&centre.y===z)return
      centre.set(x,z);data.fill(0)
      for(const pockets of tiles)for(const {edge,key,r} of pockets){
        if(!edge)continue
        const width=key==='twig'?3:key==='stick'?max(1.7,r*165):key==='block'?5.75:7
        for(let i=0;i<edge.length;i+=2)stamp(edge[i],edge[i+1],width)
      }
      map.needsUpdate=true
    },
    dispose(){map.dispose()}
  }
}
