import {distance,radius,sign} from './ecology.js'

// North is -Z. Positive angles point clockwise from the player's view.
export function relativeBearing(player,target){
  const delta=Math.atan2(target.x-player.x,player.z-target.z)-player.yaw
  return Math.atan2(Math.sin(delta),Math.cos(delta))
}

// A small navigation grid is used only for the optional guided walk. Each
// segment is checked against the very same trunks and boulders as keyboard input.
export function obstacles(world){
  return [...world.trees,...world.rocks.filter(r=>r.r>=.25),sign]
}
export function clearLine(from,to,obstacles,space=0){
  const u=to.x-from.x,v=to.z-from.z,l=u*u+v*v
  for(const obs of obstacles){
    if(obs===to)continue
    const a=obs.x-from.x,b=obs.z-from.z
    const t=Math.max(0,Math.min(1,(a*u+b*v)/(l||1)))
    if((a-t*u)**2+(b-t*v)**2 < ((obs.r||.14)+space)**2)return false
  }
  return true
}
export function walkPath(from,to,obstacles,stop=1.65){
  const stride=.46,n=Math.ceil(radius*2/stride)+4,origin=radius+.9
  const toNode=p=>Math.round((p.x+origin)/stride)+Math.round((p.z+origin)/stride)*n
  const pos=i=>({x:(i%n)*stride-origin,z:Math.floor(i/n)*stride-origin})
  const dist=new Float32Array(n*n).fill(Infinity),prev=new Int32Array(n*n).fill(-1)
  const start=toNode(from),open=[{i:start,score:0}]
  dist[start]=0
  const blocked=new Uint8Array(n*n)
  for(const o of obstacles){
    const c=toNode(o),r=(o.r||.14)+.36
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      const k=c+i+j*n
      if(distance(o,pos(k))<r)blocked[k]=1
    }
  }
  let end
  while(open.length&&open.length<5000){
    let best=0
    for(let i=1;i<open.length;i++)if(open[i].score<open[best].score)best=i
    const cur=open.splice(best,1)[0].i
    if(blocked[cur]===2)continue
    blocked[cur]=2
    const p=cur===start?from:pos(cur),d=distance(p,to)
    if(d<=stop&&clearLine(p,to,obstacles)){end=cur;break}
    for(const delta of [1,-1,n,-n,1+n,1-n,n-1,-1-n]){
      const next=cur+delta
      if(blocked[next])continue
      const q=pos(next)
      if(Math.hypot(q.x,q.z)>radius-.08)continue
      const cost=dist[cur]+distance(p,q)
      if(cost>=dist[next]-.00001)continue
      dist[next]=cost;prev[next]=cur
      open.push({i:next,score:cost+distance(q,to)})
    }
  }
  if(end===undefined)return null
  let route=[]
  for(let i=end;i!==start&&i!==-1;i=prev[i])route.push(pos(i))
  const result=[]
  let point=from
  while(route.length){
    let j=0
    while(j<route.length-1&&!clearLine(point,route[j],obstacles,.285))j++
    point=route[j];result.push(point);route=route.slice(0,j)
  }
  return result
}
