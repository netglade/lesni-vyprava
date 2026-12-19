import * as T from './vendor/three.module.min.js'
import {mushroom,cutBase} from './mushrooms.js'
import {forestFinish} from './fruit-light.js'
import {terrainSurface,litterAt} from './ecology.js'

// Prepare each specimen beyond visual range and keep it through the entire
// approach and harvest. A separate eviction radius prevents boundary churn.
const far=19, buffer=3, release=26
export function orchard(scene,world,random,plane,shadowMat,light){
  const surfaces=light&&forestFinish(light)
  const up=new T.Vector3(0,1,0),normal=new T.Vector3()
  const ground=terrainSurface()
  const items=world.finds.map(f=>{
    const {x,z}=f,root=new T.Group(),angle=random()*Math.PI*2
    root.position.set(x,ground(x,z)-Math.min(.015,f.scale*.010),z)
    root.visible=false
    scene.add(root)
    return {f,root,angle:f.index===0?.03:angle,model:null,foot:null,base:null,cut(){
      if(!this.base){
        this.base=cutBase(f)
        surfaces?.apply(this.base,f)
        this.base.rotation.y=this.angle
        root.add(this.base)
      }
    }}
  })
  function load(item){
    const {f,root,angle}=item,{x,z}=f
    if(!f.taken){
      const cover=litterAt(f,world.month)
      item.model=mushroom(f.id,f.variant,f.condition,true,false,cover)
      surfaces?.apply(item.model.children[0],f)
      item.model.rotation.y=angle
      root.add(item.model)
    }
    const foot=new T.Mesh(plane,shadowMat)
    foot.position.y=(ground(x,z)-root.position.y+.0025)/(f.scale*1.085)
    normal.set(ground(x-.04,z)-ground(x+.04,z),.08,ground(x,z-.04)-ground(x,z+.04)).normalize()
    foot.quaternion.setFromUnitVectors(up,normal)
    root.add(foot);item.foot=foot
    if(f.taken)finish(item)
  }
  function releaseModel(item){
    if(item.model){
      item.model.children[0].geometry.dispose()
      item.root.remove(item.model);item.model=null
    }
  }
  function finish(item){
    item.cut();releaseModel(item)
    item.foot.scale.setScalar(.32)
  }
  function unload(item){
    if(!item.foot)return
    releaseModel(item)
    item.base?.geometry.dispose();item.base=null
    item.root.clear();item.foot=null
  }
  return {
    items,
    move(p){
      let next=null,best=(far+buffer)**2
      for(const item of items){
        const {f,root}=item,d=(p.x-f.x)**2+(p.z-f.z)**2
        if(d>release*release){root.visible=false;unload(item);continue}
        if(d>far*far){
          root.visible=false
          if(!item.foot&&d<best){next=item;best=d}
          continue
        }
        if(!item.foot)load(item)
        else if(f.taken&&item.model)finish(item)
        // The last few pixels ease out only at the distant draw boundary.
        root.scale.setScalar(f.scale*1.085*(1-T.MathUtils.smoothstep(Math.sqrt(d),15,far)))
        root.visible=true
      }
      if(next)load(next)
    },
    dispose(){
      for(const item of items){unload(item);scene.remove(item.root)}
      surfaces?.dispose()
    }
  }
}
