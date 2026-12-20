import {BufferAttribute} from './vendor/three.module.min.js'

// The distant stand uses the original positions, bark coordinates and normals.
// Only its triangle indices are new. All ring offsets are in vertices.
export class DistantWood {
  indices=[]
  strip(a,b,columns,reverse=false){
    for(let i=1;i<columns.length;i++){
      const l=columns[i-1],r=columns[i]
      if(reverse)this.indices.push(a+l,a+r,b+l,a+r,b+r,b+l)
      else this.indices.push(a+l,b+l,a+r,b+l,b+r,a+r)
    }
  }
  stem(base,rows,sides,parts,cap){
    // Keep both margins and the crest of every root. The final column is
    // the duplicate at the bark seam, with its own texture coordinate.
    const columns=[0]
    for(let j=0;j<sides;j+=parts+1)columns.push(j+parts/2,j+parts,j+parts+1)
    let prev=base
    for(let i=1;i<rows;i++){
      if(i===1||i===3)continue
      const next=base+i*(sides+1)
      this.strip(prev,next,columns)
      prev=next
    }
    if(cap!==undefined)this.cap(cap,sides,columns)
  }
  root(base,steps,parts){
    const columns=[0,parts/2,parts]
    let prev=base
    for(let i=0;i<steps;i+=3){
      const next=base+Math.min(i+3,steps)*(parts+1)
      this.strip(prev,next,columns,true)
      prev=next
    }
  }
  branch(base,first,steps,sides,radius,cap){
    // Fine twigs disappear below a pixel. Shorten the path of thinner
    // branches but keep the elbows of heavy limbs and both end rings.
    if(radius<.009)return
    const count=Math.min(sides,radius>.06?5:3),columns=[0]
    for(let j=1;j<=count;j++)columns.push(Math.round(j*sides/count))
    if(first!==base)this.strip(base,first,columns)
    const stride=radius>.045?1:radius>.023?2:3
    let prev=first
    for(let i=0;i<steps;i+=stride){
      const next=first+Math.min(i+stride,steps)*(sides+1)
      this.strip(prev,next,columns)
      prev=next
    }
    if(cap!==undefined)this.cap(cap,sides,columns)
  }
  cap(center,sides,columns){
    const rim=center-sides-1
    for(let i=1;i<columns.length;i++)this.indices.push(rim+columns[i],rim+columns[i-1],center)
  }
  attach(geometry,faces){
    const Type=geometry.attributes.position.count>65535?Uint32Array:Uint16Array
    const data=new Type(faces.length+this.indices.length)
    data.set(faces)
    data.set(this.indices,faces.length)
    geometry.setIndex(new BufferAttribute(data,1))
    geometry.setDrawRange(0,faces.length)
    geometry.userData.fullWood=faces.length
  }
}

export function selectWood(geometry,distance){
  const near=geometry.userData.fullWood
  // Use the nearest edge of the stand. Keep a margin on the return trip
  // to avoid switching back and forth during short steps.
  if(distance>(geometry.drawRange.start?12:14))geometry.setDrawRange(near,geometry.index.count-near)
  else geometry.setDrawRange(0,near)
}
