import {species} from './atlas.js'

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

// Rebuild the payload from the allowlist so save data never enters the event.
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

// Public capture token for the EU project.
const projectToken='phc_AmpKCUV3KJaufjWn9Z28Tqm4aRPirtKwPACpkAqqZz7y'
export const gameOrigin='https://lesni-vyprava.netglade.dev'
export function testMode(client=globalThis){
  if(!client.document||client.navigator?.webdriver||client.process?.versions?.node)return true
  if(/HeadlessChrome|Playwright|Puppeteer|Lighthouse|Codex|ChatGPT-User|GPTBot/i.test(client.navigator?.userAgent||''))return true
  const query=new URLSearchParams(client.location.search)
  return ['test','statistika','zpomalenySber'].some(key=>query.has(key))
}

export async function record(event,properties={},client=globalThis){
  if(client.location?.origin!==gameOrigin||testMode(client))return
  const action=sanitize({event,properties})
  if(!action)return
  try{
    const response=await client.fetch('https://eu.i.posthog.com/i/v0/e/',{
      method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
      keepalive:true,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        api_key:projectToken,event,distinct_id:'lesni-vyprava-hosting',
        timestamp:new Date(Math.floor(Date.now()/60000)*60000).toISOString(),
        properties:{...action.properties,$process_person_profile:false,$geoip_disable:true}
      })
    })
    if(!response.ok)client.console?.warn('PostHog:',event,response.status)
  }catch{
    client.console?.warn('PostHog:',event,'network error')
  }
}

// Sum the increments, never the running totals. Round the endpoints first so
// the increments still add up after saving and continuing an expedition.
export function checkpoint(trip){
  const elapsed_s=Math.round(trip.elapsed)
  const added_s=elapsed_s-(trip.lastPickSecond??0)
  trip.lastPickSecond=elapsed_s
  return {elapsed_s,added_s:Math.max(0,added_s)}
}
