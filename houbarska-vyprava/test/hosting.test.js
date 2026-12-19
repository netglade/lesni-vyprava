import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {serve,count,publish} from '../hosting/counts.js'

const start=Date.UTC(2026,1,1,12),hour=3600000
function memory(){
  const rows=new Map()
  return {
    rows,alarm:null,
    get(key){return structuredClone(rows.get(key))},
    put(key,row){rows.set(key,structuredClone(row))},
    delete(key){rows.delete(key)},
    getAlarm(){return this.alarm},
    setAlarm(at){this.alarm=at},
    list({end,limit}){
      return new Map([...rows].filter(([key])=>!end||key<end).slice(0,limit))
    }
  }
}

test('Hosting počítá jen úspěšné požadavky na povolené soubory a nepředává hlavičky ani adresy',async()=>{
  const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url)))
  const fields=[]
  const env={POSTHOG_PROJECT_TOKEN:'test',TOTALS:{getByName(name){
    assert.equal(name,'site')
    return {async count(...args){fields.push(args)}}
  }}}
  async function visit(path,status=200,method='GET',host='game.example'){
    const request=new Request('https://'+host+path+'?player=secret',{method,headers:{cookie:'secret','user-agent':'secret','CF-Connecting-IP':'192.0.2.1'}})
    const response=new Response(null,{status})
    env.ASSETS={fetch:async r=>{assert.equal(r,request);return response}}
    assert.equal(await serve(request,env,{waitUntil(){}}),response)
  }
  for(const path of config.assets.run_worker_first)await visit(path)
  await visit('/map.js',304)
  await visit('/map.js',404)
  await visit('/map.js',200,'HEAD')
  await visit('/map.js',200,'GET','localhost')
  await visit('/nothing')
  await visit('/art/les.bin')
  assert.deepEqual(fields,[['home'],['home'],['forest'],['specimen'],['basket'],['map'],['map']])
})

test('PostHog EU přijímá jeden součet za uzavřenou hodinu bez údajů o uživateli',async()=>{
  const storage=memory(),sent=[]
  await count(storage,'home',start)
  await count(storage,'home',start+500)
  await count(storage,'forest',start+3000)
  assert.equal(storage.alarm,start+hour)
  await count(storage,'map',start+hour)
  await publish(storage,'test',start+hour+30,async(url,options)=>{
    assert.equal(url,'https://eu.i.posthog.com/i/v0/e/')
    assert.deepEqual(options.headers,{'Content-Type':'application/json'})
    sent.push(JSON.parse(options.body))
    return {ok:true}
  })
  assert.deepEqual(sent,[{api_key:'test',event:'game_hourly_totals',distinct_id:'lesni-vyprava-hosting',
    timestamp:new Date(start).toISOString(),properties:{
      home:2,forest:1,specimen:0,basket:0,map:0,$process_person_profile:false,$geoip_disable:true
    }}])
  assert.equal(storage.alarm,start+2*hour)
  assert.equal(storage.rows.size,1)
  assert.equal(storage.get(String(start+hour)).map,1)
})

test('Nedostupný PostHog ponechá součet k opakování, úspěch jej odstraní',async()=>{
  const storage=memory(),now=start+hour
  await count(storage,'basket',start)
  await publish(storage,'test',now,async()=>({ok:false}))
  assert.equal(storage.alarm,now+300000)
  assert.equal(storage.rows.size,1)
  await publish(storage,'test',now+300000,async()=>({ok:true}))
  assert.equal(storage.rows.size,0)
})
