import {species} from '../dist/atlas.js'
import {gameOrigin} from '../dist/events.js'

const kinds=new Set(species.map(item=>item.id))
const integer=(min,max)=>v=>Number.isSafeInteger(v)&&v>=min&&v<=max
const boolean=v=>typeof v==='boolean'
const mushroom=v=>kinds.has(v)
const timing={elapsed_s:integer(0,31536000),added_s:integer(0,31536000)}
const basket={count:integer(1,10000),weight_g:integer(1,10000000)}
const schema={
  game_opened:{},
  expedition_started:{month:integer(6,11),repeat:boolean},
  expedition_resumed:{source:v=>v==='menu'||v==='save'},
  forest_load_failed:{},
  feature_used:{feature:v=>['atlas','map','basket','guide','photo'].includes(v)},
  atlas_completed:{},
  mushroom_examined:{species:mushroom,first:boolean},
  mushroom_answered:{species:mushroom,guess:v=>v==='?'||mushroom(v)},
  mushroom_picked:{species:mushroom,...basket,...timing},
  expedition_completed:{...basket,...timing}
}

// Rebuild the payload from the allowlist. No browser IDs, URLs, save data or
// request headers cross the boundary into the shared queue.
export function sanitize(data){
  if(typeof data?.event!=='string'||!Object.hasOwn(schema,data.event))return null
  const {event,properties:p}=data
  if(!p||typeof p!=='object'||Array.isArray(p))return null
  const fields=Object.entries(schema[event])
  if(Object.keys(p).length!==fields.length||!fields.every(([k,valid])=>valid(p[k])))return null
  if(p.added_s>p.elapsed_s)return null
  const properties=Object.fromEntries(fields.map(([k])=>[k,p[k]]))
  if(event==='mushroom_answered')properties.result=p.guess==='?'?'unknown':p.guess===p.species?'correct':'wrong'
  return {event,properties}
}

export async function serve(request,env,ctx){
  const url=new URL(request.url)
  if(url.pathname!=='/events')return env.ASSETS.fetch(request)
  const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
  if(request.method!=='POST')return reply(405)
  if(url.origin!==gameOrigin||request.headers.get('Origin')!==gameOrigin)return reply(403)
  if(!env.POSTHOG_PROJECT_TOKEN)return reply(204)
  if(/HeadlessChrome|Playwright|Puppeteer|Lighthouse|Codex|ChatGPT-User|GPTBot/i.test(request.headers.get('User-Agent')||''))return reply(204)
  if(request.headers.get('Content-Type')!=='application/json')return reply(415)
  if(Number(request.headers.get('Content-Length'))>512)return reply(413)
  let action
  try{
    const body=await request.text()
    if(body.length>512)return reply(413)
    action=sanitize(JSON.parse(body))
  }catch{return reply(400)}
  if(!action)return reply(400)
  ctx.waitUntil(env.TOTALS.getByName('site').add(action))
  return reply(202)
}

// A UUID belongs to a single queued event, never to a player or expedition.
// The alarm sends a batch independently of any visitor's HTTP request.
export async function enqueue(storage,action,now){
  const uuid=crypto.randomUUID()
  await storage.put('event:'+now+':'+uuid,{
    ...action,uuid,timestamp:new Date(Math.floor(now/60000)*60000).toISOString()
  })
  if(await storage.getAlarm()===null)await storage.setAlarm(now+30000)
}

export async function publish(storage,token,now,request=fetch){
  if(!token)return
  const rows=await storage.list({limit:100})
  if(!rows.size)return
  const batch=Array.from(rows,([key,row])=>{
    // Let pending totals from the previous deployment drain once.
    const action=key.startsWith('event:')?row:{
      event:'game_hourly_totals',properties:row,timestamp:new Date(Number(key)).toISOString()
    }
    return {...action,distinct_id:'lesni-vyprava-hosting',
      properties:{...action.properties,$process_person_profile:false,$geoip_disable:true}}
  })
  let sent=false
  try{
    const response=await request('https://eu.i.posthog.com/batch/',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({api_key:token,batch})
    })
    if(response.ok){
      await storage.delete([...rows.keys()])
      sent=true
    }
  }finally{
    if(!sent||rows.size===100)await storage.setAlarm(now+(sent?1000:60000))
  }
}
