import * as T from './vendor/three.module.min.js'

// Hit the rendered triangles, including cap damage, the stipe and any leaf
// resting on it. A screen-space circle would also select the empty corners.
export const reach=3.18
export function sight(items,camera,clear){
  const ray=new T.Raycaster(),ndc=new T.Vector2(),hits=[],point=new T.Vector3()
  return {
    at(x=0,y=0,range=reach){
      if(Math.abs(x)>1||Math.abs(y)>1)return null
      ray.setFromCamera(ndc.set(x,y),camera)
      let best=null,depth=Infinity
      for(const {model,root,f} of items){
        if(!model||!root.visible||!model.visible||f.taken)continue
        if((f.x-camera.position.x)**2+(f.z-camera.position.z)**2>range**2)continue
        hits.length=0
        ray.intersectObject(model.children[0],false,hits)
        if(hits.length&&hits[0].distance<depth){
          best=f;point.copy(hits[0].point);depth=hits[0].distance
        }
      }
      if(!best)return null
      const d=-point.applyMatrix4(camera.matrixWorldInverse).z
      return clear(x*.5+.5,y*.5+.5,d)?best:null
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
