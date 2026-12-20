import * as T from './vendor/three.module.min.js'
import {mushroom,cutBase,footRadius,liveModel,baseMesh} from './mushrooms.js'
import {unpackGeometry} from './geometry-transfer.js'
import {mossCover} from './light.js'
import {forestFinish} from './fruit-light.js'
import {fruitShadows} from './fruit-shadow.js'
import {terrainSurface,litterAt,moisture} from './ecology.js'

// Prepare each specimen beyond visual range and keep it through the entire
// approach and harvest. A separate eviction radius prevents boundary churn.
const far=19, buffer=3, release=26
export function orchard(scene,world,random,light,streamed=false){
  const surfaces=light&&forestFinish(light)
  // Only nearby stems cast a resolvable contact shadow. Fade the last
  // slot before two finds swap order in a dense cluster.
  const roots=Array.from({length:8},()=>new T.Vector4()),nearby=[]
  const shadows=fruitShadows(roots.length)
  const contacts={roots:{value:roots},rootCount:{value:0},...shadows.uniforms}
  const ground=terrainSurface()
  const items=world.finds.map(f=>{
    const {x,z}=f,root=new T.Group(),angle=random()*Math.PI*2
    root.position.set(x,ground(x,z)-Math.min(.015,f.scale*.010),z)
    root.visible=false
    scene.add(root)
    const site={wet:T.MathUtils.clamp(moisture(x,z),0,1),moss:mossCover(x,z,world.month??9,world.trees)}
    return {f,root,site,angle:f.index===0?.03:angle,model:null,base:null,
      radius:footRadius(f)/f.scale,shadowScale:1,
      cut(){
        if(!this.base){
          this.base=this.foot?baseMesh(this.foot):cutBase(f,site)
          this.foot=null
          surfaces?.apply(this.base,f,site)
          this.base.rotation.y=this.angle
          root.add(this.base)
        }
      }
    }
  })
  function load(item,data){
    const {f,root,angle,site}=item
    if(data){
      item.foot=unpackGeometry(data.foot)
      item.profile=data.profile
    }
    if(!f.taken){
      item.model=data?liveModel(f.id,{geometry:unpackGeometry(data.body),roughness:data.roughness}):
        mushroom(f.id,f.variant,f.condition,true,false,litterAt(f,world.month),site)
      surfaces?.apply(item.model.children[0],f,site)
      item.model.rotation.y=angle
      root.add(item.model)
    }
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
    item.shadowScale=.32
  }
  function unload(item){
    if(!item.model&&!item.base)return
    releaseModel(item)
    item.foot?.dispose();item.foot=null;item.profile=null
    item.base?.geometry.dispose();item.base=null
    item.root.clear()
  }
  return {
    items,contacts,
    plan(p,ahead,offer){
      for(const item of items){
        const {f,angle,site}=item
        const distance=Math.hypot(p.x-f.x,p.z-f.z)
        const forward=Math.hypot(ahead.x-f.x,ahead.z-f.z)
        if(distance>release&&forward>far+1)unload(item)
        if(item.model||item.base||distance>far+buffer&&forward>far)continue
        const priority=distance-far+.15*(forward-distance)
        offer('f'+f.index,priority,{f,angle,site,cover:litterAt(f,world.month)},data=>load(item,data))
      }
    },
    move(p){
      nearby.length=0
      let next=null,best=(far+buffer)**2
      for(const item of items){
        const {f,root}=item,d=(p.x-f.x)**2+(p.z-f.z)**2
        if(d>release*release){root.visible=false;if(!streamed)unload(item);continue}
        if(d>far*far){
          root.visible=false
          if(!streamed&&!item.model&&!item.base&&d<best){next=item;best=d}
          continue
        }
        if(!item.model&&!item.base){
          if(streamed)continue
          load(item)
        }
        else if(f.taken&&item.model)finish(item)
        // The last few pixels ease out only at the distant draw boundary.
        root.scale.setScalar(f.scale*1.085*(1-T.MathUtils.smoothstep(Math.sqrt(d),15,far)))
        root.visible=true
        if(d<25){item.distance=Math.sqrt(d);nearby.push(item)}
      }
      if(next)load(next)
      nearby.sort((a,b)=>a.distance-b.distance)
      const limit=nearby[roots.length]?.distance??5
      const count=Math.min(nearby.length,roots.length)
      contacts.rootCount.value=count
      for(let i=0;i<count;i++){
        const {f,radius,shadowScale,distance}=nearby[i]
        const fade=T.MathUtils.smoothstep(limit-distance,0,Math.min(1,limit*.25))
        roots[i].set(f.x,f.z,Math.max(.001,f.scale*shadowScale*fade),radius)
        shadows.update(i,nearby[i],fade)
      }
    },
    dispose(){
      for(const item of items){unload(item);scene.remove(item.root)}
      surfaces?.dispose()
      shadows.dispose()
    }
  }
}
