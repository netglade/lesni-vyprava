import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkpoint,gameOrigin,record} from '../dist/events.js'
import {serve,enqueue,publish,sanitize} from '../hosting/events.js'

const now=Date.UTC(2026,1,1,12,10,35)
function memory(){
  const rows=new Map()
  return {
    rows,alarm:null,
    put(key,row){rows.set(key,structuredClone(row))},
    delete(keys){keys.forEach(k=>rows.delete(k))},
    getAlarm(){return this.alarm},
    setAlarm(at){this.alarm=at},
    list({limit}){return new Map([...rows].slice(0,limit))}
  }
}

test('Čas přibývá jen při sběru a v cíli. Obnovení hry zachovává mezisoučet.',()=>{
  const trip={elapsed:35.6}
  const a=checkpoint(trip)
  const restored=JSON.parse(JSON.stringify(trip))
  restored.elapsed=94.4
  const b=checkpoint(restored)
  restored.elapsed=133.8
  const finish=checkpoint(restored)
  assert.deepEqual([a,b,finish],[{elapsed_s:36,added_s:36},{elapsed_s:94,added_s:58},{elapsed_s:134,added_s:40}])
  assert.equal(a.added_s+b.added_s+finish.added_s,finish.elapsed_s)
  assert.equal(checkpoint(restored).added_s,0)
})

test('Server odmítne čas mimo sběr a cíl, neznámé události, skryté identifikátory a neplatné údaje',()=>{
  const time={elapsed_s:61,added_s:30},basket={weight_g:156,count:1}
  for(const [event,properties] of Object.entries({
    game_opened:{},expedition_started:{month:8,repeat:false},expedition_resumed:{source:'menu'},
    feature_used:{feature:'map'},mushroom_examined:{species:'smrk',first:true},
    mushroom_answered:{species:'smrk',guess:'?'},atlas_completed:{},forest_load_failed:{}
  })){
    assert.ok(sanitize({event,properties}),event)
    assert.equal(sanitize({event,properties:{...properties,...time}}),null)
    assert.equal(sanitize({event,properties:{...properties,player:'test'}}),null)
  }
  for(const event of ['constructor','__proto__','play_progress','heartbeat','$identify']){
    assert.equal(sanitize({event,properties:{}}),null)
  }
  const picked={event:'mushroom_picked',properties:{...basket,...time,species:'smrk'}}
  assert.deepEqual(sanitize(picked),picked)
  for(const bad of [{species:'free text'},{count:0},{elapsed_s:-1},{added_s:62},{weight_g:1.9},{elapsed_s:'61'}]){
    assert.equal(sanitize({...picked,properties:{...picked.properties,...bad}}),null)
  }
  assert.ok(sanitize({event:'expedition_completed',properties:{...basket,...time,count:6}}))
  for(const [guess,result] of [['?','unknown'],['smrk','correct'],['hnedy','wrong']]){
    assert.equal(sanitize({event:'mushroom_answered',properties:{species:'smrk',guess}}).properties.result,result)
  }
})

test('Hra odesílá události bez cookies jen na vlastní produkční doméně, výpadek nic nepřeruší',async()=>{
  const calls=[]
  const client={document:{},location:{},async fetch(...args){calls.push(args);throw Error('offline')}}
  for(const origin of ['null','http://localhost:3916','https://preview.example',gameOrigin]){
    client.location.origin=origin
    await record('game_opened',{},client)
  }
  assert.equal(calls.length,1)
  const [url,options]=calls[0]
  assert.equal(url,'/events')
  assert.equal(options.credentials,'omit')
  assert.equal(options.mode,'same-origin')
  assert.deepEqual(JSON.parse(options.body),{event:'game_opened',properties:{}})
})

test('Testovací režimy na produkci neposílají ani sběr, dokončení nebo čas',async()=>{
  const calls=[]
  const client={document:{},location:{origin:gameOrigin},fetch:(...args)=>calls.push(args)}
  const time=checkpoint({elapsed:84})
  for(const mode of [
    {navigator:{webdriver:true}},{process:{versions:{node:'24'}}},{document:undefined},
    ...['?test=1','?statistika=1','?zpomalenySber','?other=1&test=1'].map(search=>({location:{origin:gameOrigin,search}}))
  ]){
    for(const event of ['game_opened','mushroom_picked','expedition_completed']){
      await record(event,time,{...client,...mode})
    }
  }
  assert.deepEqual(calls,[])
})

test('Worker předá pouze povolenou akci, běžné požadavky na soubory nic nezaznamenají',async()=>{
  const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url)))
  assert.deepEqual(config.assets.run_worker_first,['/events'])
  assert.equal('https://'+config.routes[0].pattern,gameOrigin)
  const actions=[]
  const env={POSTHOG_PROJECT_TOKEN:'test',ASSETS:{fetch:()=>new Response('asset')},
    TOTALS:{getByName(name){assert.equal(name,'site');return {async add(data){actions.push(data)}}}}}
  const ctx={waitUntil(){}}
  const action={event:'feature_used',properties:{feature:'guide'}}
  function send(data,origin=gameOrigin,agent='Browser'){
    return serve(new Request(gameOrigin+'/events',{
      method:'POST',headers:{Origin:origin,'Content-Type':'application/json','User-Agent':agent,'CF-Connecting-IP':'192.0.2.1',cookie:'secret'},
      body:JSON.stringify(data)
    }),env,ctx)
  }
  assert.equal(await (await serve(new Request(gameOrigin+'/forest.js'),env,ctx)).text(),'asset')
  assert.equal((await send(action,'https://other.example')).status,403)
  for(const agent of ['HeadlessChrome/128','Codex','Chrome-Lighthouse']){
    assert.equal((await send(action,gameOrigin,agent)).status,204)
  }
  assert.equal((await send({event:'feature_used',properties:{feature:'gps'}})).status,400)
  assert.equal((await send('a'.repeat(520))).status,413)
  assert.equal((await send({...action,distinct_id:'secret'})).status,202)
  assert.deepEqual(actions,[action])
})

test('PostHog EU přijímá akce bez identity hráče. Při výpadku zůstávají ve frontě se stejným UUID.',async()=>{
  const storage=memory(),sent=[]
  const action={event:'mushroom_picked',properties:{count:1,species:'smrk',weight_g:120,elapsed_s:50,added_s:50}}
  await enqueue(storage,action,now)
  await enqueue(storage,{event:'game_opened',properties:{}},now+1000)
  assert.equal(storage.alarm,now+30000)
  const request=async(url,options)=>{
    assert.equal(url,'https://eu.i.posthog.com/batch/')
    assert.deepEqual(options.headers,{'Content-Type':'application/json'})
    sent.push(JSON.parse(options.body))
    return {ok:sent.length>1}
  }
  await publish(storage,'test',now+30000,request)
  assert.equal(storage.rows.size,2)
  assert.equal(storage.alarm,now+90000)
  await publish(storage,'test',now+90000,request)
  assert.deepEqual(sent[0],sent[1])
  assert.equal(storage.rows.size,0)
  const [a,b]=sent[0].batch
  assert.notEqual(a.uuid,b.uuid)
  assert.equal(a.distinct_id,b.distinct_id)
  assert.equal(a.timestamp,'2026-02-01T12:10:00.000Z')
  assert.deepEqual(a.properties,{...action.properties,$process_person_profile:false,$geoip_disable:true})
  assert.deepEqual(b.properties,{$process_person_profile:false,$geoip_disable:true})
})
