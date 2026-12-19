// Only names of ordinary game resources cross the boundary into the counter.
const files=new Map([
  ['/','home'],['/index.html','home'],['/forest.js','forest'],
  ['/specimen.js','specimen'],['/map.js','map'],['/basket.js','basket']
])
export async function serve(request,env,ctx){
  const response=await env.ASSETS.fetch(request)
  if(request.method!=='GET'||![200,304].includes(response.status))return response
  const {protocol,hostname,pathname}=new URL(request.url)
  const field=files.get(pathname)
  if(field&&protocol==='https:'&&env.POSTHOG_PROJECT_TOKEN&&!['localhost','127.0.0.1','[::1]'].includes(hostname)){
    ctx.waitUntil(env.TOTALS.getByName('site').count(field))
  }
  return response
}

const hour=3600000
const bucket=now=>Math.floor(now/hour)*hour
export async function count(storage,field,now){
  const start=bucket(now)
  const key=String(start)
  const row=await storage.get(key)??{home:0,forest:0,specimen:0,map:0,basket:0}
  if(!Object.hasOwn(row,field))return
  row[field]++
  await storage.put(key,row)
  if(await storage.getAlarm()===null)await storage.setAlarm(start+hour)
}

// Only closed hours are sent. There is one shared source ID for the entire site.
export async function publish(storage,token,now,request=fetch){
  if(!token)return
  try{
    const closed=await storage.list({end:String(bucket(now)),limit:24})
    for(const [key,properties] of closed){
      const response=await request('https://eu.i.posthog.com/i/v0/e/',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          api_key:token,event:'game_hourly_totals',distinct_id:'lesni-vyprava-hosting',
          timestamp:new Date(Number(key)).toISOString(),
          properties:{...properties,$process_person_profile:false,$geoip_disable:true}
        })
      })
      if(!response.ok)break
      await storage.delete(key)
    }
  }finally{
    const [oldest]=(await storage.list({limit:1})).keys()
    if(oldest)await storage.setAlarm(Math.max(now+5*60000,Number(oldest)+hour))
  }
}
