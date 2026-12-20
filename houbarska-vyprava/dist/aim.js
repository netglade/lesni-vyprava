import * as T from './vendor/three.module.min.js'

export const reach=3.18
export function sight(items,camera,clear){
  const ray=new T.Raycaster(),ndc=new T.Vector2(),hits=[],point=new T.Vector3()
  const nearby=[],center=new T.Vector3(),probe=new T.Vector2()
  function trace(x,y,expand){
    let best=null,depth=Infinity,offset=Infinity
    if(!expand)ray.setFromCamera(ndc.set(x,y),camera)
    for(const {model,f} of nearby){
      const mesh=model.children[0]
      let u=x,v=y,gap=0
      if(expand){
        // Halving the offset from each projected centre doubles its silhouette
        // without changing the model or the depth used for occlusion.
        mesh.geometry.boundingBox.getCenter(center).applyMatrix4(mesh.matrixWorld).project(camera)
        if(Math.abs(center.z)>1)continue
        u=(x+center.x)*.5;v=(y+center.y)*.5
        if(Math.abs(u)>1||Math.abs(v)>1)continue
        gap=((x-u)*camera.aspect)**2+(y-v)**2
        if(gap>offset)continue
        ray.setFromCamera(ndc.set(u,v),camera)
      }
      hits.length=0
      ray.intersectObject(mesh,false,hits)
      const hit=hits[0]
      if(hit&&(gap<offset||hit.distance<depth)){
        best=f;offset=gap;depth=hit.distance
        point.copy(hit.point);probe.set(u,v)
      }
    }
    return best
  }
  return {
    at(x=0,y=0,range=reach){
      if(Math.abs(x)>1||Math.abs(y)>1)return null
      nearby.length=0
      for(const item of items){
        const {model,root,f}=item
        if(!model||!root.visible||!model.visible||f.taken)continue
        if((f.x-camera.position.x)**2+(f.z-camera.position.z)**2<=range**2)nearby.push(item)
      }
      // A direct hit always wins over a neighbour's expanded outline.
      const best=trace(x,y,false)??trace(x,y,true)
      if(!best)return null
      const d=-point.applyMatrix4(camera.matrixWorldInverse).z
      return clear(probe.x*.5+.5,probe.y*.5+.5,d)?best:null
    },
    // The top ring of the stem is inside the cap, even on an asymmetric
    // specimen. Guide the optional auto-walk towards this actual 3D point.
    aimAt(f){
      const mesh=items[f.index]?.model?.children[0]
      if(!mesh)return null
      const g=mesh.geometry,start=g.userData.stipe[0],p=g.attributes.position
      const center=new T.Vector3()
      for(let j=0;j<78;j++){
        center.x+=p.getX(start+j);center.y+=p.getY(start+j);center.z+=p.getZ(start+j)
      }
      return center.multiplyScalar(1/78).applyMatrix4(mesh.matrixWorld)
    }
  }
}
