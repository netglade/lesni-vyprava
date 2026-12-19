import {automatedAgent,gameOrigin,sanitize} from '../dist/events.js'

const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})

export async function serve(request,env,send=fetch){
  const url=new URL(request.url)
  if(url.pathname!=='/events')return env.ASSETS.fetch(request)
  if(request.method!=='POST')return reply(405)
  if(url.origin!==gameOrigin||request.headers.get('Origin')!==gameOrigin)return reply(403)
  if(url.search||automatedAgent.test(request.headers.get('User-Agent')||''))return reply(403)
  if(request.headers.get('Content-Type')!=='application/json')return reply(415)
  if(Number(request.headers.get('Content-Length'))>512)return reply(413)
  let action
  try{
    // Streamed requests can omit Content-Length.
    const body=new Uint8Array(512)
    let size=0
    for await(const chunk of request.body){
      if(size+chunk.length>body.length)return reply(413)
      body.set(chunk,size)
      size+=chunk.length
    }
    action=sanitize(JSON.parse(new TextDecoder().decode(body.subarray(0,size))))
  }catch{return reply(400)}
  if(!action)return reply(400)
  const {event,properties}=action
  if(event==='mushroom_answered'){
    const {guess,species}=properties
    properties.result=guess==='?'?'unknown':guess===species?'correct':'wrong'
  }
  if(event==='diagnostic_capture_test')properties.transport='worker'

  // Build a fresh request. Never pass through player headers or arbitrary fields.
  if(!env.POSTHOG_PROJECT_TOKEN){
    console.error('Missing PostHog project token')
    return reply(503)
  }
  try{
    const response=await send('https://eu.i.posthog.com/i/v0/e/',{
      method:'POST',redirect:'manual',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json','CF-Connecting-IP':'0.0.0.0'},
      body:JSON.stringify({
        api_key:env.POSTHOG_PROJECT_TOKEN,event,distinct_id:'lesni-vyprava-hosting',
        timestamp:new Date(Math.floor(Date.now()/60000)*60000).toISOString(),
        properties:{...properties,$process_person_profile:false,$geoip_disable:true}
      })
    })
    if(response.ok)return reply(204)
    console.error('PostHog rejected event',event,response.status)
  }catch(error){
    console.error('PostHog request failed',event,error.name)
  }
  return reply(502)
}
