import {gameOrigin,sanitize,testMode} from './events.js'

const query=new URLSearchParams(location.search)
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
const dev=local&&query.get('glitchless')==='1'
export const performanceAvailable=!query.has('nogd')&&
  (location.origin===gameOrigin&&!testMode()||dev&&!['test','statistika','zpomalenySber'].some(key=>query.has(key)))

let sdk,adapter,inspectScene,renderer,forestContext,profile,tools,ready
let enabled=false,timingPaused=true,generation=0

function quietly(task){
  try{return task()}catch{/* A telemetry failure must never interrupt the game. */}
}

export function startPerformance(share,renderProfile,gameTools){
  profile=renderProfile;tools=gameTools
  setPerformanceEnabled(share)
}

function startSdk(){
  ready=import('./vendor/glitchless.min.js').then(({Glitchless,instrumentThree,inspectScene:inspectThreeScene})=>{
    if(!enabled)return
    sdk=Glitchless.init({
      service:'lesni-vyprava',
      version:document.querySelector('.gameVersion').textContent.trim().replace(/^v/,''),
      intake:'https://api.glitchless.gg',
      clientToken:'gl_pub_c3vlyOEgr0rlubvSDZixxOxt',
      env:dev?'dev':'prod',
      sessionType:dev?'synthetic':'user',
      privacy:'full',
      positions:false,
      properties:{graphics:profile},
      overlay:dev,
      webmcp:dev
    })
    adapter=instrumentThree
    inspectScene=inspectThreeScene
    sdk.setEnabled(enabled)
    sdk.pauseTiming(timingPaused)
    if(dev){
      for(const [name,description,handler] of tools){
        sdk.registerTool(name,description,{type:'object',properties:{}},async()=>{
          try{return await handler()}catch{return {status:'unavailable'}}
        })
      }
    }
    if(forestContext)observeForest(forestContext)
  }).catch(()=>{}).finally(()=>{ready=null})
}

export function setPerformanceEnabled(on){
  if(!performanceAvailable||enabled===on)return
  enabled=on
  generation++
  if(sdk)quietly(()=>sdk.setEnabled(on))
  else if(on&&!ready)startSdk()
}

export function performanceEvent(method,...args){
  if(!enabled)return
  if(sdk)quietly(()=>sdk[method](...args))
  else{
    const queued=generation
    ready?.then(()=>{if(generation===queued)quietly(()=>sdk?.[method](...args))})
  }
}

export function trackPerformance(event,properties={}){
  if(!performanceAvailable||!enabled)return
  const action=sanitize({event,properties})
  if(!action)return
  if(event==='mushroom_answered'){
    const {guess,species}=action.properties
    action.properties.result=guess==='?'?'unknown':guess===species?'correct':'wrong'
  }
  performanceEvent('track',event,action.properties)
}

export function timeGameplay(active){
  if(!performanceAvailable||timingPaused===!active)return
  timingPaused=!active
  quietly(()=>sdk?.pauseTiming(timingPaused))
}

export function observeForest(context){
  if(!performanceAvailable)return
  forestContext=context
  if(!sdk)return
  quietly(()=>{
    if(context.renderer!==renderer){
      adapter(sdk,context)
      renderer=context.renderer
    }else{
      // The game reuses the renderer but replaces the scene and camera for each expedition.
      const current=sdk.render
      current.scene=context.scene
      current.camera=context.camera
      current.inspectScene=options=>inspectScene(context.scene,options)
    }
    sdk.render.screenshot=context.screenshot
  })
}

export async function sendBugReport(note,screenshot){
  await ready
  try{return !!(await sdk?.reportBug({note,screenshot:screenshot||false}))?.sent}
  catch{return false}
}
