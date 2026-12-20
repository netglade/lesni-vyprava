import * as T from './vendor/three.module.min.js'

// Keep the worker's typed arrays and precomputed bounds. Recalculating the
// sphere at the first frustum test would walk the whole mesh on the UI thread.
export function packGeometry(g,buffers){
  if(!g)return null
  const attributes={}
  for(const [name,{array,itemSize,normalized}] of Object.entries(g.attributes)){
    attributes[name]={array,itemSize,normalized}
    buffers.push(array.buffer)
  }
  const {groups,userData,boundingBox,boundingSphere}=g,index=g.index.array
  buffers.push(index.buffer)
  return {attributes,index,groups,userData,boundingBox,boundingSphere}
}

export function unpackGeometry(data){
  if(!data)return null
  const g=new T.BufferGeometry()
  for(const [name,{array,itemSize,normalized}] of Object.entries(data.attributes)){
    g.setAttribute(name,new T.BufferAttribute(array,itemSize,normalized))
  }
  g.setIndex(new T.BufferAttribute(data.index,1))
  g.groups=data.groups
  g.userData=data.userData
  g.boundingBox=new T.Box3().copy(data.boundingBox)
  g.boundingSphere=new T.Sphere().copy(data.boundingSphere)
  return g
}
