// Follow actual motion, including strafing and backing up. On a guided
// walk, follow the bends of the planned path instead of looking through trees.
function predict(p,points,dx,dz,reach){
  if(!points?.length)return {x:p.x+dx*reach,z:p.z+dz*reach}
  let from=p
  for(const to of points){
    const x=to.x-from.x,z=to.z-from.z,d=Math.hypot(x,z)
    if(d>reach)return {x:from.x+x*reach/d,z:from.z+z*reach/d}
    reach-=d
    from=to
  }
  return from
}

const byDistance=(a,b)=>a.priority-b.priority
const createWorker=()=>new Worker(new URL('./forest-worker.js',import.meta.url),{type:'module'})

export function geometryStream(fruit,duff,origin,spawn=createWorker){
  let worker,stopped=false,restarted=false,loading=true
  let resolve,reject
  const ready=new Promise((yes,no)=>{resolve=yes;reject=no})
  const pending=new Map()
  let queue=[],results=[],id=0,more=false
  let last,dx=0,dz=0,target
  function plan(p,points){
    if(last){
      const x=p.x-last.x,z=p.z-last.z,d=Math.hypot(x,z)
      if(d<.25&&target===points?.[0]&&!(more&&!queue.length))return
      if(d>=.25){dx=x/d;dz=z/d}
    }
    last={x:p.x,z:p.z}
    target=points?.[0]
    const wanted=new Map()
    function offer(key,priority,input,attach){
      wanted.set(key,{key,priority,input,attach})
    }
    fruit.plan(p,predict(p,points,dx,dz,11),offer)
    duff.plan(p,predict(p,points,dx,dz,6),offer)
    // An expired request stays in the in-flight count until it returns.
    // Even an immediate turn back cannot revive that particular result.
    for(const job of pending.values()){
      if(!wanted.has(job.key))job.stale=true
      if(!job.stale)wanted.delete(job.key)
    }
    results=results.filter(job=>{
      const current=wanted.get(job.key)
      if(!current)return false
      job.priority=current.priority
      wanted.delete(job.key)
      return true
    })
    queue=Array.from(wanted.values()).sort(byDistance)
    more=!loading&&queue.length>24
    if(more)queue.length=24
  }
  function dispatch(){
    // Prime the complete starting view behind the loading screen. During
    // play keep at most four requests in transit and eight buffered in all.
    while(queue.length&&pending.size<4&&(loading||pending.size+results.length<8)){
      const job=queue.shift()
      pending.set(++id,job)
      worker.postMessage({...job.input,id})
    }
    if(loading&&!pending.size&&!queue.length){loading=false;resolve()}
  }
  function receive({data}){
    const job=pending.get(data.id)
    if(!job||stopped)return
    restarted=false
    pending.delete(data.id)
    if(!job.stale){
      if(loading)job.attach(data.result)
      else results.push({...job,result:data.result})
    }
    dispatch()
  }
  function fail(error){
    if(stopped)return
    worker.terminate()
    pending.clear()
    if(loading){stopped=true;reject(error);return}
    // Keep every resident mesh in place while replacing a failed worker.
    if(restarted){stopped=true;console.error(error);return}
    restarted=true
    last=null
    queue=[]
    connect()
  }
  function connect(){
    worker=spawn()
    worker.onmessage=receive
    worker.onerror=worker.onmessageerror=fail
    try{worker.postMessage(duff.source())}
    catch(error){worker.terminate();throw error}
  }
  connect()
  plan(origin)
  dispatch()
  return {
    ready,
    move(p,points){
      if(stopped||loading)return
      plan(p,points)
      const until=performance.now()+2
      results.sort(byDistance)
      while(results.length&&performance.now()<until){
        const {attach,result}=results.shift()
        attach(result)
      }
      dispatch()
    },
    dispose(){
      stopped=true
      worker.terminate()
      pending.clear()
      results.length=queue.length=0
    }
  }
}
