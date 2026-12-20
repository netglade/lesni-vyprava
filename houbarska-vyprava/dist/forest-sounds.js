import {elevation,moisture} from './ecology.js'

// Distances and heights are in metres. The stereo field recordings already
// have a left/right bias, so only steer them by the difference in direction.
export const forestClips={
  creak:{first:[2,12],interval:[44,90],reach:12,near:8,height:5,side:-.48,
    fits:tree=>tree.h>=10&&!tree.growth?.broken},
  cone:{first:[16,35],interval:[65,125],reach:8,near:5,height:.1,side:.46,
    fits:tree=>tree.h>=7&&(tree.type==='smrk'||tree.type==='borovice')},
  drops:{first:[9,24],interval:[36,75],reach:5.5,near:3.5,height:.6,side:0,
    fits:tree=>tree.h>=4&&moisture(tree.x,tree.z)>.6},
  woodpecker:{first:[30,55],interval:[105,190],reach:48,near:36,height:7,side:.58,
    fits:tree=>tree.h>=12},
  cricket:{first:[3,9],interval:[44,90],reach:7,near:5,height:.12,side:.42}
}

// Use the trip clock, so a pause never creates a backlog of sounds.
export function forestEvents(world,rand=Math.random){
  const between=([a,b])=>a+rand()*(b-a)
  const events=Object.entries(forestClips).map(([name,clip])=>({name,clip,at:between(clip.first)}))
  // The sunny verge follows the elliptical clearing centred at (0, -8).
  const verge=world.month>=6&&world.month<=9?Array.from({length:8},(_,i)=>{
    const a=i*Math.PI/4,x=8*Math.cos(a)/.88,z=8*Math.sin(a)-8
    return {x,z,y:elevation(x,z)}
  }):[]
  let next=0,previousWind=0,drummingTree
  function choose(player,{name,clip}){
    const distant=name==='woodpecker'
    function inRange(tree){
      const d=(tree.x-player.x)**2+(tree.z-player.z)**2
      return d<=clip.reach**2&&(!distant||d>=26**2)
    }
    if(distant&&drummingTree&&inRange(drummingTree))return drummingTree
    let selected,count=0
    for(const tree of name==='cricket'?verge:world.trees){
      if(!inRange(tree)||(clip.fits&&!clip.fits(tree)))continue
      count++
      if(rand()<1/count)selected=tree
    }
    if(distant)drummingTree=selected
    return selected
  }
  return (player,time,wind)=>{
    const gust=previousWind<.28&&wind>=.28
    previousWind=wind
    if(time<next)return
    for(const event of events){
      const {name,clip}=event
      if(time<event.at||name==='creak'&&!gust)continue
      const tree=choose(player,event)
      if(!tree){event.at=time+5;continue}
      event.at=time+between(clip.interval)
      next=time+8+rand()*5
      return {name,x:tree.x,y:tree.y+clip.height,z:tree.z}
    }
  }
}
