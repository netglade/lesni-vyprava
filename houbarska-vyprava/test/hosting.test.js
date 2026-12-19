import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkpoint,gameOrigin,record,sanitize} from '../dist/events.js'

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

test('Hra odmítne čas mimo sběr a cíl, neznámé události, skryté identifikátory a neplatné údaje',()=>{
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

test('Produkční hra posílá povolené akce přímo do PostHogu EU bez cookies a údajů o hráči',async()=>{
  const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url)))
  assert.equal('https://'+config.routes[0].pattern,gameOrigin)
  assert.equal(config.assets.run_worker_first,undefined)
  const calls=[]
  const client={document:{},location:{},async fetch(...args){calls.push(args);return {ok:true}}}
  for(const origin of ['null','http://localhost:3916','https://preview.example',gameOrigin]){
    client.location.origin=origin
    await record('game_opened',{},client)
  }
  await record('game_opened',{player:'private'},client)
  await record('mushroom_answered',{species:'smrk',guess:'?'},client)
  assert.equal(calls.length,2)
  const [url,options]=calls[0]
  assert.equal(url,'https://eu.i.posthog.com/i/v0/e/')
  assert.equal(options.method,'POST')
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
  assert.equal(options.keepalive,true)
  assert.deepEqual(options.headers,{'Content-Type':'application/json'})
  const {api_key,timestamp,...body}=JSON.parse(options.body)
  assert.match(api_key,/^phc_[a-zA-Z0-9]+$/)
  assert.equal(Date.parse(timestamp)%60000,0)
  const privacy={$process_person_profile:false,$geoip_disable:true}
  assert.deepEqual(body,{event:'game_opened',distinct_id:'lesni-vyprava-hosting',properties:privacy})
  const answer=JSON.parse(calls[1][1].body)
  assert.equal(answer.distinct_id,body.distinct_id)
  assert.deepEqual(answer.properties,{species:'smrk',guess:'?',result:'unknown',...privacy})
})

test('Chyba přenosu je vidět v konzoli a nepřeruší hru',async()=>{
  const warnings=[]
  const client={document:{},location:{origin:gameOrigin},console:{warn:(...args)=>warnings.push(args)}}
  client.fetch=async()=>({ok:false,status:403})
  await record('game_opened',{},client)
  client.fetch=async()=>{throw Error('offline')}
  await record('game_opened',{},client)
  assert.deepEqual(warnings,[['PostHog:','game_opened',403],['PostHog:','game_opened','network error']])
})

test('Testovací režimy na produkci neposílají ani sběr, dokončení nebo čas',async()=>{
  const calls=[]
  const client={document:{},location:{origin:gameOrigin},fetch:(...args)=>calls.push(args)}
  const time=checkpoint({elapsed:84})
  for(const mode of [
    {navigator:{webdriver:true}},{process:{versions:{node:'24'}}},{document:undefined},
    ...['HeadlessChrome/128','Codex','Chrome-Lighthouse'].map(userAgent=>({navigator:{userAgent}})),
    ...['?test=1','?statistika=1','?zpomalenySber','?other=1&test=1'].map(search=>({location:{origin:gameOrigin,search}}))
  ]){
    const browser={...client,...mode},basket={count:6,weight_g:305,...time}
    await record('game_opened',{},browser)
    await record('mushroom_picked',{...basket,species:'smrk'},browser)
    await record('expedition_completed',basket,browser)
  }
  assert.deepEqual(calls,[])
})
