import {distance,fitsHabitat,placementScale,random,start} from './ecology.js'
import {footprints} from './groundcover.js'
import {antPath} from './insect-habitats.js'

const {cos,sin,PI}=Math

// Measure the edge of actual fronds, not the centre of a vegetation patch.
// Each bit is one direction from which a crouching player could approach.
export function understory({ferns,bilberries}){
  const grid=new Map(),cell=(x,z)=>Math.floor(x/1.6)+256*Math.floor(z/1.6)
  for(const [plants,radius] of [[ferns,.39],[bilberries,.22]])for(const {x,z,s} of plants){
    const key=cell(x,z)
    if(!grid.has(key))grid.set(key,[])
    grid.get(key).push({x,z,r:radius*s})
  }
  return (x,z)=>{
    const key=cell(x,z)
    let gap=1,screen=0,count=0
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const rows=grid.get(key+i+j*256)
      if(!rows)continue
      for(const p of rows){
        const dx=p.x-x,dz=p.z-z,d=Math.sqrt(dx*dx+dz*dz)-p.r
        gap=Math.min(gap,d)
        if(d<.36){
          screen|=1<<(Math.round(Math.atan2(dz,dx)*4/PI)&7)
          count++
        }
      }
    }
    return {gap,screen,count}
  }
}

function obstacles(world,plan,layout,sites,seeds){
  const fixed=footprints()
  for(const t of world.trees)fixed.add(t.x,t.z,t.r+.52)
  for(const p of world.rocks)fixed.add(p.x,p.z,p.r+.24)
  for(const p of plan.conifers)fixed.add(p.x,p.z,.33*p.s+.20)
  for(const p of plan.saplings)fixed.add(p.x,p.z,.38*p.s+.14)
  for(const site of sites)if(site.kind==='nest'){
    fixed.add(site.x,site.z,.85)
    for(let i=0;i<=48;i++){
      const p=antPath(site,i/48)
      fixed.add(p.x,p.z,.23)
    }
  }
  // Keep the stem and cut clear without mowing a ring around the cap.
  for(const {key,list} of layout.groups.values()){
    const r={twig:.26,grass:.06,sorrel:.05}[key]
    if(r)for(const p of list)fixed.add(p.x,p.z,r)
  }
  for(const band of seeds)if(band.kind==='grass'){
    for(const rows of band.entries)for(const p of rows)fixed.add(p.x,p.z,.065)
  }
  return fixed
}

// Give the most sheltered sites first choice for difficult finds. Round
// once per expedition so a short season still has a quarter of each extreme.
function difficulties(finds,cover,rand){
  const ranked=[]
  for(const f of finds){
    if(distance(f,start)<3)continue
    const {gap,count}=cover(f.x,f.z)
    ranked.push({f,score:gap-.045*count+.32*placementScale(f)+.28*rand()})
  }
  ranked.sort((a,b)=>a.score-b.score)
  const quarter=Math.round(ranked.length/4)
  return new Map(ranked.map(({f},i)=>[f,i<quarter?'hard':i<ranked.length-quarter?'medium':'easy']))
}

export function placeFinds(world,plan,layout,sites,seeds,cover=understory(plan)){
  const rand=random(world.seed^0x738a4f)
  const levels=difficulties(world.finds,cover,rand)
  const fixed=obstacles(world,plan,layout,sites,seeds),taken=footprints(),placed=[]
  for(const f of world.finds){
    const {id,index,tree}=f,level=levels.get(f)
    if(!level){placed.push({...f});taken.add(f.x,f.z,0);continue}
    const lead=world.finds.slice(Math.max(0,index-4),index).find(q=>q.id===id&&q.tree===tree&&distance(f,q)<=1)
    const groupChance=id==='liska'?.84:['hnedy','klouzek','liskovka'].includes(id)?.61:.29
    const grouped=lead&&rand()<groupChance,disperse=lead&&!grouped
    const goal=level==='easy'?.41+rand()*.28:level==='medium'?.06+rand()*.11:-.055+rand()*.04
    let best=-Infinity,position=f
    for(let i=0;i<(disperse?85:55);i++){
      const a=rand()*2*PI,r=i===0?0:disperse?.62+2.76*rand():1.12*rand()
      const x=f.x+r*cos(a),z=f.z+r*sin(a),p={x,z}
      if(distance(p,start)<5||!fitsHabitat(p,id,world.trees[tree]))continue
      if(fixed.near(x,z,0)||layout.occupied.near(x,z,.32)||taken.near(x,z,.36))continue
      // An unprocessed specimen may need its original position as a fallback.
      if(world.finds.some(q=>q.index>index&&(q.x-x)**2+(q.z-z)**2<.36**2))continue
      const {gap,screen,count}=cover(x,z)
      if(gap<-.075||screen===255||count>9)continue
      let score=-5*Math.abs(gap-goal)+rand()*.15
      score+=level==='hard'?.15*Math.min(count,4):-.08*count
      if(disperse){
        score-=.35*Math.abs(distance(placed[lead.index],p)-(id==='liska'?1.42:2.22))+.11*r
      }else if(grouped){
        score-=8*Math.max(0,distance(placed[lead.index],p)-.89)+.58*r
      }else score-=.81*r
      if(!grouped&&taken.near(x,z,1.08))score-=5
      if(score>best){best=score;position=p}
    }
    placed.push({...f,x:position.x,z:position.z,difficulty:level})
    taken.add(position.x,position.z,0)
  }
  return placed
}
