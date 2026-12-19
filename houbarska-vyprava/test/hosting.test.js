import {test} from 'node:test'
import {serve} from '../hosting/events.js'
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
})

const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url)))
const env={POSTHOG_PROJECT_TOKEN:'test-token',ASSETS:{fetch:()=>new Response('asset')}}
function request(action,headers={},path='/events'){
  return new Request(gameOrigin+path,{
    method:'POST',headers:{Origin:gameOrigin,'Content-Type':'application/json',...headers},
    body:JSON.stringify(action)
  })
}

test('Produkční hra posílá jen povolené údaje na /events a Worker počká na PostHog EU',async()=>{
  assert.equal('https://'+config.routes[0].pattern,gameOrigin)
  assert.deepEqual(config.assets.run_worker_first,['/events'])
  assert.match(config.vars.POSTHOG_PROJECT_TOKEN,/^phc_[a-zA-Z0-9]+$/)
  assert.equal(config.durable_objects,undefined)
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
  assert.equal(url,'/events')
  assert.equal(options.method,'POST')
  assert.equal(options.mode,'same-origin')
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'origin')
  assert.equal(options.keepalive,true)
  assert.deepEqual(options.headers,{'Content-Type':'application/json'})
  assert.deepEqual(JSON.parse(options.body),{event:'game_opened',properties:{}})
  const sent=[]
  for(const [path,opts] of calls){
    const req=new Request(gameOrigin+path,{...opts,headers:{...opts.headers,Origin:gameOrigin,
      'User-Agent':'Browser','CF-Connecting-IP':'192.0.2.1',Cookie:'private',Referer:gameOrigin+'/private'}})
    const result=await serve(req,env,async(target,init)=>{
      assert.equal(target,'https://eu.i.posthog.com/i/v0/e/')
      assert.equal(init.method,'POST')
      assert.equal(init.redirect,'manual')
      assert.deepEqual(init.headers,{'Content-Type':'application/json','CF-Connecting-IP':'0.0.0.0'})
      sent.push(JSON.parse(init.body))
      return Response.json({status:'Ok'})
    })
    assert.equal(result.status,204)
    assert.equal(result.headers.get('Cache-Control'),'no-store')
  }
  assert.equal(sent.length,2)
  const {api_key,timestamp,...body}=sent[0]
  assert.equal(api_key,env.POSTHOG_PROJECT_TOKEN)
  assert.equal(Date.parse(timestamp)%60000,0)
  const privacy={$process_person_profile:false,$geoip_disable:true}
  assert.deepEqual(body,{event:'game_opened',distinct_id:'lesni-vyprava-hosting',properties:privacy})
  assert.equal(sent[1].distinct_id,body.distinct_id)
  assert.deepEqual(sent[1].properties,{species:'smrk',guess:'?',result:'unknown',...privacy})
})

test('Worker sám určí výsledek odpovědi a odliší kontrolní přenos',async()=>{
  const send=async action=>{
    let payload
    const response=await serve(request(action),env,async(url,init)=>{
      payload=JSON.parse(init.body)
      return Response.json({status:'Ok'})
    })
    assert.equal(response.status,204)
    return payload
  }
  for(const [guess,result] of [['?','unknown'],['smrk','correct'],['hnedy','wrong']]){
    const answer=await send({event:'mushroom_answered',properties:{species:'smrk',guess}})
    assert.equal(answer.properties.result,result)
  }
  const diagnostic=await send({event:'diagnostic_capture_test',properties:{}})
  assert.equal(diagnostic.properties.transport,'worker')
})

test('Worker odmítne cizí původ, testovací klienty a neplatné akce ještě před odesláním',async()=>{
  const action={event:'game_opened',properties:{}}
  let calls=0
  const run=req=>serve(req,env,async()=>{calls++;return new Response()})
  assert.equal(await (await run(new Request(gameOrigin+'/atlas.js'))).text(),'asset')
  for(const [req,status] of [
    [new Request(gameOrigin+'/events'),405],
    [request(action,{Origin:'https://example.org'}),403],
    [request(action,{'User-Agent':'HeadlessChrome'}),403],
    [request(action,{},'/events?test=1'),403],
    [request(action,{'Content-Type':'text/plain'}),415],
    [request('x'.repeat(513)),413],
    [request({event:'$identify',properties:{}}),400],
    [request({event:'game_opened',properties:{player:'private'}}),400],
    [request({event:'mushroom_answered',properties:{species:'smrk',guess:'?',result:'correct'}}),400]
  ])assert.equal((await run(req)).status,status)
  assert.equal(calls,0)
})

test('Worker nahlásí chybu PostHogu bez opakování a bez citlivého obsahu',async t=>{
  const log=t.mock.method(console,'error',()=>{})
  const req=()=>request({event:'game_opened',properties:{}})
  let calls=0
  const reject=async()=>{calls++;return new Response('private',{status:429})}
  assert.equal((await serve(req(),{},reject)).status,503)
  assert.equal((await serve(req(),env,reject)).status,502)
  assert.equal((await serve(req(),env,async()=>{calls++;throw new Error('private')})).status,502)
  assert.equal(calls,2)
  assert.deepEqual(log.mock.calls.map(c=>c.arguments),[
    ['Missing PostHog project token'],['PostHog rejected event','game_opened',429],
    ['PostHog request failed','game_opened','Error']
  ])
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
