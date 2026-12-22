import {livingTitle} from './title.js'
import {mobile} from './mobile.js'
import {mouseLock,lookAround} from './mouse.js'
import {record as recordPostHog,checkpoint} from './events.js'
import {load,store,opening} from './startup.js'
import {observeForest,performanceAvailable,performanceEvent,sendBugReport,setPerformanceEnabled,startPerformance,timeGameplay,trackPerformance} from './performance.js'
import {forestImage,posterImage} from './report-image.js'
import {reach} from './aim.js'
import {finishTrip,continueTrip} from './progress.js'
import {walkPath,obstacles,relativeBearing} from './walk.js'
import {icon,setupIcons} from './icons.js'
import {windAt} from './wind.js'
import {adaptiveResolution} from './resolution.js'
import {sound,isPlaying,harvestVoice,setWind,quietForest,preloadForestAudio} from './audio.js'
const $=q=>document.querySelector(q)
setupIcons()
import {conditions,collectible,byId,generate,start,sign,distance,elevation,GOAL,radius,district,months,under} from './ecology.js'
import {species} from './atlas.js'
const home=$('#home'),forest=$('#forest'),canvas=$('#world'),loading=$('#loading'),modal=$('#dialog'),sheet=$('#sheet')
const objective=$('#objective')
$('#goalCount').textContent=GOAL
let world,view,player,running=false,muted=false,trip,history,guide=null,focus=null,chosen=null
let releaseBasket=null
function clearBasket(){releaseBasket?.();releaseBasket=null}
let page='',updateViewer=()=>{},actionTime=null
let route=null, barriers=[],scoreUntil=0
let previous=0,clock=0,quality=1,frames=0,frameTime=0,noticeTimer,saveDelay=0
const resolution=adaptiveResolution()
const showStats=new URLSearchParams(location.search).has('statistika')
let keys=new Set(),stick={x:0,y:0},drag,movingTouch,duck=false
let activeUntil=0,selection=0
function activity(){activeUntil=performance.now()+60000}
const slowPick=new URLSearchParams(location.search).has('zpomalenySber')
const finishRadius=3.15
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const total=()=>trip.basket.reduce((sum,id)=>sum+world.finds[id].weight,0)
const weight=grams=>(grams/1000).toLocaleString('cs-CZ',{minimumFractionDigits:1,maximumFractionDigits:1})+' kg'
history=load('history',{seen:[],record:0,trips:0,biggest:0})
let saved=load('trip',null)
let sharePerformance=load('sharePerformance',true)!==false
let performanceMonth=null
function record(event,properties){
  trackPerformance(event,properties)
  recordPostHog(event,properties)
}
function startPerformanceTrip(resume){
  if(trip.continuing)return
  performanceMonth=months[trip.month]
  performanceEvent('levelStart',performanceMonth,{resumed:resume})
}
function endPerformanceTrip(completed=false){
  if(!performanceMonth)return
  if(completed)performanceEvent('levelComplete',performanceMonth,{durationS:Math.round(trip.elapsed),score:trip.basket.length})
  else performanceEvent('levelAbandon',performanceMonth)
  performanceEvent('clearLevel')
  performanceMonth=null
}
muted=load('muted',false)
function save(){
  if(!view||!loading.hidden||trip.done)return
  const {x,z,yaw,pitch}=player
  saved={...trip,player:{x,z,yaw,pitch}}
  store('trip',saved)
}
function syncSound(gesture=false){
  sound(!muted&&!document.hidden,updateButtons,gesture)
}
function updateButtons(){
  const audible=isPlaying()
  for(const btn of document.querySelectorAll('[data-do="sound"]')){
    btn.innerHTML=icon(audible?'sound':'mute')
    btn.title=audible?'Vypnout zvuk':'Zapnout zvuk'
    btn.setAttribute('aria-label',btn.title)
  }
  for(const btn of document.querySelectorAll('[data-do="full"]')){
    btn.hidden=!document.fullscreenEnabled
    btn.innerHTML=icon(document.fullscreenElement?'exit':'full')
    btn.title=document.fullscreenElement?'Ukončit celou obrazovku':'Celá obrazovka'
    btn.setAttribute('aria-label',btn.title)
  }
  $('.start span').textContent=saved?'Pokračovat':history.trips?'Nová výprava':'Hurá do lesa'
  home.querySelector('[data-do="month"]').hidden=!saved
  for(const btn of document.querySelectorAll('[data-do="bugReport"]')){
    btn.hidden=!performanceAvailable||!sharePerformance
  }
}
syncSound()
updateButtons()
document.addEventListener('fullscreenchange',updateButtons)
function tell(message,ms=3200){
  const n=$('#notice')
  n.textContent=message;n.hidden=false;clearTimeout(noticeTimer)
  noticeTimer=setTimeout(()=>n.hidden=true,ms)
}
function resetInputs(){
  selection++
  keys.clear();route=null;stick.x=stick.y=0;drag=movingTouch=null
  $('#joystick div').style.transform=''
}
let usingMouse=matchMedia('(pointer:fine)').matches
document.addEventListener('pointerdown',e=>{
  usingMouse=e.pointerType==='mouse'
  if(!usingMouse)mouse.release()
},true)
const mouse=mouseLock(canvas,()=>{
  if(actionTime)completePick()
  if(running)pause()
},mouseHint)
function mouseHint(){
  if(running&&usingMouse&&canvas.requestPointerLock&&!mouse.locked()){
    tell('Rozhlížej se tažením nebo šipkami. Kliknutím do lesa zkusíš myš znovu zamknout.',4500)
  }
}
function lockMouse(){
  if(usingMouse)mouse.request()
}
function close(relock=true){
  clearBasket()
  page='';updateViewer=()=>{}
  modal.close();sheet.replaceChildren();resetInputs()
  if(!forest.hidden && !trip.done){
    running=true;previous=performance.now();activity()
    if(relock)lockMouse()
  }
}
function goHome(){
  endPerformanceTrip()
  mouse.release()
  objective.hidden=true
  save();running=false;forest.hidden=true;home.hidden=false
  close();title.enter();updateButtons();$('#notice').hidden=true
}
// Let the opening shot have the connection first. A player can also start
// a trip immediately, before the first frame or even the poster is ready.
let preloading=false
function preloadGame(){
  if(preloading)return
  preloading=true
  preloadForestAudio()
  if(!mobile)import('./forest-assets.js').then(({preload})=>preload()).catch(()=>{})
}
async function begin(resume,month=9){
  if(!loading.hidden||actionTime)return
  // The main menu hides the current forest just like a pause.
  if(resume&&view&&!trip.done&&resume.seed===world.seed&&resume.month===world.month){
    home.hidden=true;forest.hidden=false
    close()
    startPerformanceTrip(true)
    record('expedition_resumed',{source:'menu'})
    return
  }
  endPerformanceTrip()
  clearBasket()
  running=false;modal.close();page='';updateViewer=()=>{}
  title.showPoster(loading.querySelector('img'))
  home.hidden=forest.hidden=true
  loading.hidden=false
  preloadGame()
  // Use the start gesture before loading the forest consumes user activation.
  lockMouse()
  objective.hidden=!!resume
  $('#notice').hidden=true
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  try{
    const {makeForest}=await import('./forest.js')
    trip=resume||{seed:Math.floor(Math.random()*2147483647),month,basket:[],answers:{},elapsed:0,stands:2}
    // Keep the original obstacles around a returning player's saved position.
    const base=generate(trip.seed,trip.month,trip.stands??1)
    for(const id of trip.basket)base.finds[id].taken=true
    view?.dispose();view=null;actionTime=null
    view=await makeForest(canvas,base,trip.player,context=>{
      observeForest({...context,screenshot:captureForest})
    })
    world=view.world
    barriers=[...obstacles(world),...view.obstacles]
    player={...start,yaw:-.065,pitch:-.274,...trip.player}
    player.y=view.ground(player.x,player.z)+1.32
    forest.classList.remove('photo')
    duck=false;$('#duck').classList.remove('active')
    guide=null;focus=null;resetInputs();clock=0;frames=0;frameTime=0;quality=1
    resolution.reset()
    scoreUntil=0
    forest.hidden=false
    updateScore()
    render(0)
    loading.hidden=true;running=true;previous=performance.now()
    mouseHint()
    activity()
    startPerformanceTrip(!!resume)
    if(resume)record('expedition_resumed',{source:'save'})
    else record('expedition_started',{month,repeat:!!saved||history.trips>0})
    save()
  }catch(e){
    mouse.release()
    objective.hidden=true
    record('forest_load_failed')
    performanceEvent('error',e,{where:'forest_load'})
    view?.dispose();view=null
    console.error(e);loading.hidden=true;home.hidden=false;forest.hidden=true;running=false
    tell('Les se nepodařilo načíst. Ověř připojení a podporu WebGL 2 v prohlížeči.',7500)
  }
}
const returnDue=()=>!trip.continuing&&trip.basket.length>=GOAL
function basketCount(){
  const n=trip.basket.length
  return !trip.continuing&&n<=GOAL?n+' ze '+GOAL:n+' hub'
}
function updateScore(){
  $('#score').textContent=basketCount()
  if(returnDue())guide=sign
}
const action=$('#action'),reticle=$('#reticle'),waypoint=$('#waypoint'),walkKey=$('#waypoint kbd'),pack=$('#loadpack')
function projectAction(){
  const atSign=trip.basket.length>=GOAL&&distance(sign,player)<finishRadius&&(!trip.continuing||!guide||guide===sign)
  const selected=player.photo?null:view.hover()??(atSign?sign:null)
  if(focus===selected&&action.hidden===!selected)return
  focus=selected
  reticle.classList.toggle('onFruit',!!focus&&focus!==sign)
  action.hidden=!focus
  action.classList.toggle('finish',focus===sign)
  const signLabel=trip.continuing?'Zobrazit výsledky':'Dokončit výpravu'
  if(focus===sign)action.querySelector('span').textContent=signLabel
  action.setAttribute('aria-label',focus===sign?signLabel:'Prozkoumat houbu')
}
function updateNav(){
  if(guide&&guide!==sign&&(guide.taken||guide.index in trip.answers&&!route))guide=null
  if(guide===sign&&!route&&!returnDue()&&distance(sign,player)<finishRadius)guide=null
  // A detour to another mushroom must not lose the way home.
  if(!guide&&returnDue())guide=sign
  const showScore=clock<scoreUntil&&focus!==sign&&!route
  const showGuide=!!guide&&!showScore&&(guide!==sign||distance(sign,player)>=finishRadius)
  // The forest clock starts after loading, however long the build took.
  if(!objective.hidden&&(clock>=6||showScore||showGuide||player.photo))objective.hidden=true
  if(pack.hidden===showScore)pack.hidden=!showScore
  if(waypoint.hidden===showGuide)waypoint.hidden=!showGuide
  if(waypoint.hidden)return
  if(walkKey.hidden===mouse.locked())walkKey.hidden=!walkKey.hidden
  const homeward=guide===sign
  const label=homeward?'Zpět k rozcestníku':'Nález · '+Math.round(distance(player,guide))+' m'
  const text=route?'Zastavit':label
  if(waypoint.lastElementChild.textContent!==text){
    waypoint.lastElementChild.textContent=text
    waypoint.title=route?'Zastavit chůzi':homeward?'Dojít k rozcestníku':'Dojít blíž'
  }
  waypoint.firstElementChild.style.transform='rotate('+relativeBearing(player,guide)+'rad)'
}
function drawForest(time,resolution,progress=0){
  const wind=windAt(time)
  setWind(player.photo?null:time)
  view.render(player,time,resolution,progress,wind,route?.points)
}
function render(dt){
  const held=code=>keys.has(code)?1:0
  let forward=held('KeyW')-held('KeyS')-stick.y,side=held('KeyD')-held('KeyA')+stick.x
  if(side||forward||drag||held('ArrowRight')||held('ArrowLeft')||held('ArrowDown')||held('ArrowUp'))route=null
  if(route){
    const target=route.points[0]||(route.to===sign?sign:view.aimAt(route.to))||route.to
    const a=relativeBearing(player,target)
    const pitch=route.points.length?-.265:route.to===sign?-.07:Math.atan2((target.y??elevation(target.x,target.z)+.08)-player.y,distance(target,player))
    player.yaw+=clamp(a,-dt*2.35,dt*2.35)
    player.pitch+=(pitch-player.pitch)*Math.min(1,dt*6.4)
    if(!route.points.length){
      if(Math.abs(a)<.002&&Math.abs(player.pitch-pitch)<.002){
        player.yaw+=relativeBearing(player,target)
        player.pitch=clamp(pitch,-1.47,1.56)
        if(guide!==sign)guide=null
        route=null
      }
    }else{
      const d=distance(target,player)
      if(d<.19)route.points.shift()
      else if(Math.abs(a)<.84){
        forward=Math.cos(a)*Math.min(1,d*4);side=Math.sin(a)*Math.min(1,d*4)
      }
    }
  }
  const strength=Math.max(1,Math.hypot(side,forward)),speed=(duck?1.38:held('ShiftLeft')||held('ShiftRight')?4.6:2.56)*dt/strength
  player.yaw+=dt*1.98*(held('ArrowRight')-held('ArrowLeft'))
  player.pitch=clamp(player.pitch+dt*1.42*(held('ArrowUp')-held('ArrowDown')),-1.47,1.56)
  if(side||forward){
    const {x,z,yaw}=player
    player.x+=(Math.cos(yaw)*side+Math.sin(yaw)*forward)*speed
    player.z+=(Math.sin(yaw)*side-Math.cos(yaw)*forward)*speed
    for(const obj of barriers){
      if(Math.abs(obj.x-player.x)>1.2)continue
      const d=distance(obj,player),min=(obj.r||.14)+.26
      if(d<min&&d>0){
        player.x+=(player.x-obj.x)*(min-d)/d
        player.z+=(player.z-obj.z)*(min-d)/d
      }
    }
    const l=Math.hypot(player.x,player.z)
    if(l>radius){
      player.x*=radius/l;player.z*=radius/l
      if($('#notice').hidden)tell('Okraj revíru. Vrať se mezi stromy.',2200)
    }
    if(route&&dt>0&&Math.hypot(x-player.x,z-player.z)<.001){
      if((route.stuck+=dt)>.4){route=null;tell('V cestě je překážka. Zkus ji obejít.')}
    }else if(route)route.stuck=0
    view.walk(player,player.x-x,player.z-z,dt)
  }
  player.y+=(view.ground(player.x,player.z)+(duck?.55:1.32)-player.y)*Math.min(1,dt*12)
  clock+=dt
  drawForest(clock,quality)
  projectAction();updateNav()
  if((saveDelay+=dt)>2){saveDelay=0;save()}
}
const title=livingTitle($('#living'),load,store,preloadGame)
title.enter(opening)
function animate(now){
  requestAnimationFrame(animate)
  timeGameplay(!loading.hidden||running||!!actionTime)
  const dt=(now-previous)/1000
  previous=now
  if(!document.hidden&&(running||actionTime||page==='inspect')){
    if(keys.size||stick.x||stick.y||route)activeUntil=now+60000
    if(now<activeUntil)trip.elapsed+=clamp(dt,0,.25)
  }
  const menu=!home.hidden&&loading.hidden
  const menuTime=menu&&!modal.open?now*.001:null
  // Keep the poster on phones while the forest is cached for instant resume.
  // Starting a second WebGL renderer here can push Safari over its memory limit.
  const animateMenu=menu&&(!mobile||!view)
  title.frame(now,animateMenu,modal.open,menuTime===null?0:windAt(menuTime))
  if(!actionTime&&!running){setWind(menuTime);quietForest()}
  if(actionTime){
    actionTime.elapsed+=Math.max(0,Math.min(58,now-actionTime.last))*actionTime.rate
    actionTime.last=now
    const t=Math.min(1,actionTime.elapsed/actionTime.duration)
    actionTime.voice.follow(t)
    drawForest(clock+t*actionTime.duration/1000,quality,t)
    if(t>=1)completePick()
  }else if(running){
    if(!player.photo)quality=resolution.frame(dt)
    if(showStats&&dt<.3&&dt>.001){frameTime+=dt;frames++}
    if(frames>=60){
      let output=document.getElementById('mereni')
      if(!output){
        output=document.createElement('output');output.id='mereni'
        output.style.cssText='position:fixed;top:15%;left:2%;background:#000c;color:white;padding:6px;z-index:20;pointer-events:none'
        document.body.append(output)
      }
      output.textContent=Math.round(frames/frameTime)+' sn./s · '+Math.round((player.photo?1:quality)*100)+' %'
      frames=0;frameTime=0
    }
    render(clamp(dt,0,.09))
  }else if(modal.open)updateViewer(now)
}
requestAnimationFrame(animate)
async function select(pointer){
  // Submit both rays against the frame that was clicked. Mouse clicks prefer
  // the reticle. Touches use only the finger position, including auto-walk.
  const id=++selection,locked=pointer&&mouse.locked()
  if((!pointer||locked)&&focus===sign){act(sign);return}
  const centered=!pointer||locked||pointer.pointerType==='mouse'?view.target(0,0,locked&&!focus?8:reach):null
  let pointed=null
  if(pointer&&!locked){
    const bounds=canvas.getBoundingClientRect()
    const x=(pointer.clientX-bounds.left)/bounds.width*2-1,y=1-(pointer.clientY-bounds.top)/bounds.height*2
    pointed=view.target(x,y,8,'pointer')
  }
  const target=(await centered)??(await pointed)
  if(id!==selection||!running||player.photo)return
  if(!target&&pointer){
    if(!locked&&pointer.pointerType==='mouse'&&canvas.requestPointerLock){
      $('#notice').hidden=true
      lockMouse()
    }
    return
  }
  if(target&&distance(target,player)>reach){
    if(pointer){guide=target;walkTo(target)}
    return
  }
  act(target)
}
function act(item){
  if(item===sign&&trip.basket.length>=GOAL){finish();return}
  if(!item||item.taken){tell('Přijdi blíž a namiř bílou tečku na houbu.',1900);return}
  chosen=item
  const first=!trip.found&&!Object.keys(trip.answers).length
  trip.found=true
  activity()
  record('mushroom_examined',{species:item.id,first})
  findPose={zoom:.85}
  inspect()
}
function walkTo(to){
  if(route||!to){route=null;return}
  const points=walkPath(player,to,barriers,to===sign?2.45:1.98)
  if(!points){tell('Cestu k místu blokuje překážka. Zkus popojít.');return}
  route={points,to,stuck:0}
}
function guideToFind(){
  scoreUntil=0
  if(returnDue()){
    route=null;guide=sign
    if(distance(sign,player)<finishRadius)tell('Jsi u rozcestníku. Výpravu můžeš dokončit.')
    return
  }
  if(guide){guide=null;route=null;return}
  guide=world.finds.filter(f=>!f.taken&&!(f.index in trip.answers)).sort((a,b)=>distance(a,player)-distance(b,player))[0]
  if(!guide)guide=world.finds.find(f=>!f.taken&&collectible(f))
  if(guide){
    record('feature_used',{feature:'guide'})
    tell('Rozhlédni se '+under[guide.host]+'. Sleduj zlatou šipku.')
  }
}
function photoMode(on){
  resolution.clear()
  if(on)record('feature_used',{feature:'photo'})
  if(page==='pause')close()
  resetInputs()
  forest.classList.toggle('photo',on)
  player.photo=on
  if(on)quietForest()
  player.zoom=1
  if(on)tell(matchMedia('(pointer:coarse)').matches?'Tažením se rozhlížej. Klepnutím se vrátíš do hry.':'Kolečko přiblíží obraz · Enter uloží snímek · P ukončí focení',2650)
  else $('#notice').hidden=true
}
canvas.addEventListener('wheel',e=>{
  if(!running||!player.photo||e.ctrlKey||e.metaKey)return
  activity()
  e.preventDefault()
  player.zoom=clamp(player.zoom*Math.exp(-.00195*e.deltaY),1,4.2)
},{passive:false})
function captureForest(){
  return new Promise(resolve=>requestAnimationFrame(()=>{
    if(!view||forest.hidden){resolve(null);return}
    try{
      view.redraw()
      resolve(forestImage(view.context()).catch(()=>null))
    }catch{resolve(null)}
  }))
}
function snapshot(){
  // Copy immediately after drawing, before WebGL invalidates the back buffer.
  drawForest(clock,1)
  canvas.toBlob(blob=>{
    if(!blob){tell('Snímek se nepodařilo uložit.');return}
    const link=document.createElement('a'),url=URL.createObjectURL(blob)
    link.href=url;link.download='Lesni-vyprava-'+Date.now()+'.png';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),20000)
  },'image/png')
}
function crouch(){duck=!duck;player.knife=duck;$('#duck').classList.toggle('active',duck)}
canvas.addEventListener('mousemove',e=>{
  if(!running||!mouse.locked()||(!e.movementX&&!e.movementY))return
  activity()
  route=null
  lookAround(player,e.movementX,e.movementY)
})
canvas.addEventListener('click',e=>{
  if(!running||!mouse.locked()||e.button!==0)return
  if(player.photo){photoMode(false);return}
  select(e)
})
canvas.addEventListener('pointerdown',e=>{
  if(!running||drag||e.button!==0||mouse.locked())return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,fromX:e.clientX,fromY:e.clientY}
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove',e=>{
  if(!running||e.pointerId!==drag?.id||mouse.locked())return
  activity()
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  player.yaw-=dx*(e.pointerType==='touch'?.0061:.0048)/(player.zoom||1)
  player.pitch=clamp(player.pitch+dy*.0045/(player.zoom||1),-1.47,1.56)
  drag.x=e.clientX;drag.y=e.clientY
})
canvas.addEventListener('pointerup',e=>{
  if(!running||drag?.id!==e.pointerId)return
  const tap=Math.hypot(e.clientX-drag.fromX,e.clientY-drag.fromY)<6
  drag=null
  if(!tap||mouse.locked())return
  if(player.photo){photoMode(false);return}
  select(e)
})
canvas.addEventListener('pointercancel',resetInputs)
const joystick=$('#joystick')
function moveStick(e){
  if(e.pointerId!==movingTouch)return
  const r=joystick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
  const s=Math.max(r.width*.33,Math.hypot(x,y))
  stick.x=x/s;stick.y=y/s
  $('#joystick div').style.transform='translate('+stick.x*r.width*.29+'px,'+stick.y*r.width*.29+'px)'
}
joystick.onpointerdown=e=>{movingTouch=e.pointerId;joystick.setPointerCapture(e.pointerId);moveStick(e)}
joystick.onpointermove=moveStick
joystick.onlostpointercapture=()=>{stick={x:0,y:0};movingTouch=null;$('#joystick div').style.transform=''}
const pauseShortcuts={KeyB:'basket',KeyH:'atlas',KeyM:'map',KeyP:'photo',KeyR:'guide'}
const gameShortcuts={...pauseShortcuts,Tab:'pause',Escape:'pause',KeyE:'act',KeyC:'duck'}
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||!loading.hidden)return
  if(running||page==='inspect')activity()
  if(!e.repeat&&!muted&&!isPlaying()&&!e.target.closest?.('[data-do="sound"]'))syncSound(true)
  if(modal.open){
    if(page==='bugReport'&&e.target.tagName==='TEXTAREA')return
    if(page==='atlas'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
      e.preventDefault()
      if(!e.repeat)dispatch(e.key==='ArrowLeft'?'prev':'next')
      return
    }
    if(e.repeat)return
    const shortcut=pauseShortcuts[e.code]
    if(shortcut===page||(page==='detail'&&shortcut==='atlas')||(page==='inspect'&&e.code==='KeyE')){
      e.preventDefault();back();return
    }
    if(page==='inspect'&&/^Digit[123]$/.test(e.code)){
      const answer=sheet.querySelectorAll('.answers button')[Number(e.code.at(-1))-1]
      if(answer){e.preventDefault();answer.click()}
    }
    if(page==='pause'&&shortcut){e.preventDefault();dispatch(shortcut)}
    return
  }
  if(!running)return
  if(['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight'].includes(e.code)){
    e.preventDefault();keys.add(e.code);return
  }
  if(e.repeat)return
  if(player.photo){
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();photoMode(false)}
    if(e.code==='Enter'){e.preventDefault();snapshot()}
    if(e.code==='KeyC')crouch()
    return
  }
  if(e.code==='Space'&&guide){e.preventDefault();walkTo(guide);return}
  const choice=gameShortcuts[e.code]
  if(choice){e.preventDefault();dispatch(choice)}
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',resetInputs)
document.addEventListener('visibilitychange',()=>{
  syncSound()
  updateButtons()
  previous=performance.now()
  if(document.hidden){if(actionTime)completePick();save();if(running)pause()}
})
window.addEventListener('pagehide',save)
function dispatch(action,value){
  switch(action){
    case 'start':if(!saved&&history.trips)chooseMonth();else begin(saved);break
    case 'sound':muted=isPlaying();store('muted',muted);syncSound(true);updateButtons();break
    case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>tell('Prohlížeč nepovolil celou obrazovku.'));break
    case 'photo':photoMode(true);break
    case 'duck':crouch();break
    case 'guide':if(page==='pause')close();guideToFind();break
    case 'walk':walkTo(guide);break
    case 'act':select();break
    case 'pause':pause();break
    case 'home':goHome();break
    case 'close':back();break
    case 'resume':close();break
    case 'help':help();break
    case 'performanceSettings':performanceSettings();break
    case 'bugReport':openReport();break
    case 'atlas':atlas();break
    case 'map':map();break
    case 'basket':basket();break
    default:more(action,value)
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]')
  if(actionTime)return
  if(running||page==='inspect')activity()
  if(b?.dataset.do!=='sound'&&!muted&&!isPlaying())syncSound(true)
  if(b)dispatch(b.dataset.do,b.dataset.value)
})
startPerformance(sharePerformance,mobile?'mobilní':'počítač',[
  ['les_state','Stav hry, pauzy, výpravy a košíku',()=>({
    screen:page||(running?'les':'hlavní menu'),month:trip?months[trip.month]:null,
    basket:trip?.basket.length??0,scale:quality
  })],
  ['les_start','Vstoupí do výpravy z hlavní nabídky',async()=>{
    if(home.hidden||modal.open)return {status:'unavailable'}
    await begin(saved)
    return {running}
  }],
  ['les_toggle_pause','Pozastaví nebo obnoví běžící výpravu',()=>{
    if(running)pause()
    else if(page==='pause')close(false)
    return {running}
  }]
])
record('game_opened')
const safety='Pro skutečný sběr se podle hry neřiď. Neznámé houby neochutnávej a určení ověř s mykologem.'
const warn=()=>`<p class="safety">${icon('info')}<span>${safety}</span></p>`
const button=(key,label,style='',value='')=>`<button class="${style}" data-do="${key}" data-value="${value}">${label}</button>`
const heading=label=>`<h2 id="modalHeading">${label}</h2>`
const badge=s=>`<span class="badge ${s.kind==='jedlá'?'edible':s.kind==='nejedlá'?'bitter':'poison'}">${s.kind}</span>`
const dates=s=>{
  const first=months[s.months[0]]
  return first[0].toUpperCase()+first.slice(1)+' – '+months[s.months[1]]
}
const bookLink=s=>`<a href="${s.url}" target="_blank" rel="noopener noreferrer">Česká mykologická společnost</a>`
const over=(label,symbol)=>`<div class="eyebrow">${symbol?icon(symbol):''}${label}</div>`
const menuItem=(action,label,symbol,value)=>button(action,(symbol?icon(symbol):'')+label,'menuItem',value)
const homeButton=()=>button('home',icon('steps')+'Hlavní menu','textBtn')
let origin=''
let atlasIndex=0
let findPose
const journalPages=new Set(['atlas','detail','map'])

function show(name,content,size='',canClose=true){
  objective.hidden=true
  clearBasket()
  if(running)save()
  running=false;resetInputs();resolution.clear();page=name;updateViewer=()=>{}
  mouse.release()
  $('#notice').hidden=true
  modal.className=journalPages.has(name)?'journal '+size:'trail '+size
  modal.dataset.page=name
  sheet.innerHTML=(canClose?`<button class="dismiss" data-do="close" aria-label="Zavřít">${icon('close')}</button>`:'')+content
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
  focusHeading()
}
function focusHeading(){
  sheet.querySelector('h2')?.setAttribute('tabindex','-1')
  sheet.querySelector('h2')?.focus({preventScroll:true})
}
modal.addEventListener('cancel',e=>{e.preventDefault();back()})
modal.addEventListener('click',e=>{if(e.target===modal&&page!=='finish')back()})
function back(){
  if(page==='finish'){goHome();return}
  if(page==='detail'){inspect();return}
  if(page==='month'&&origin==='finish'){finish();return}
  if(['atlas','map','basket','help','performanceSettings','bugReport'].includes(page)&&origin==='pause'){pause();return}
  close()
}
function pause(){
  if(player.photo)photoMode(false)
  const place=district(player.x,player.z)+' · '+months[trip.month]
  show('pause',`<section class="trailText">
    ${over(place)}${heading('Pauza')}
    <div class="menuList">
      ${menuItem('basket','Košík','basket')}
      ${menuItem('atlas','Atlas hub','book')}
      ${menuItem('map','Mapa','map')}
      ${menuItem('photo','Fotorežim','camera')}
    </div>
    <div class="row decisions">${button('resume','Pokračovat '+icon('arrow'),'primary')}</div>
    <div class="row menuLinks">
      ${button('help',icon('help')+'Jak hrát','textBtn')}
      ${homeButton()}
      ${button('performanceSettings','Sdílení dat','textBtn')}
      ${button('bugReport','Nahlásit chybu','textBtn')}
    </div>
  </section>${home.querySelector('.corner').outerHTML}`,'single',false)
  updateButtons()
}
function performanceSettings(){
  origin=page
  show('performanceSettings',`<section class="padded">
    ${heading('Sdílení dat')}
    <label class="telemetryOption"><input id="sharePerformance" type="checkbox" ${sharePerformance?'checked':''} ${performanceAvailable?'':'disabled'}> Sdílet údaje o výkonu</label>
    <p>Glitchless v plném režimu měří plynulost, načítání, chyby a průběh výpravy. Pro porovnání výkonu dostává také údaje o prohlížeči a zařízení včetně modelu grafické karty, počtu logických jader a odhadu paměti, pokud je prohlížeč poskytne.</p>
    <p>Pro statistiku návratů Glitchless ukládá v tomto prohlížeči náhodný identifikátor instalace. Volbu sdílení si hra pamatuje. Základní statistiky herních událostí hra odesílá samostatně do PostHogu.</p>
    <p>Při odeslání hlášení Glitchless obdrží tvůj popis, údaje o hře a snímek, pokud ho přiložíš. Do popisu nepiš osobní údaje.</p>
    <p><a href="https://www.glitchless.gg/privacy.html" target="_blank" rel="noopener noreferrer">Soukromí v Glitchless</a></p>
  </section>`,'narrow')
  $('#sharePerformance').onchange=event=>{
    sharePerformance=event.target.checked
    store('sharePerformance',sharePerformance)
    setPerformanceEnabled(sharePerformance)
    if(sharePerformance&&view&&!forest.hidden&&!trip.done)startPerformanceTrip(true)
    updateButtons()
  }
}

function openReport(){
  if(!performanceAvailable||!sharePerformance)return
  origin=page
  const screenshot=(origin==='pause'?captureForest():posterImage($('#poster'))).catch(()=>null)
  show('bugReport',`<section class="padded">
    ${heading('Nahlásit chybu')}
    <form class="bugReport">
      <label for="bugNote">Co se stalo?</label>
      <textarea id="bugNote" rows="4" maxlength="2000" required></textarea>
      <label class="telemetryOption"><input id="includeShot" type="checkbox" checked> Přiložit snímek hry</label>
      <img class="bugShot" alt="Náhled snímku hry" hidden>
      <p>Hlášení odešle popis, případný snímek a poslední herní události do Glitchless. Do popisu nepiš osobní údaje.</p>
      <p role="status"></p>
      <button type="submit" class="primary">Odeslat hlášení</button>
    </form>
  </section>`,'narrow')
  const form=$('.bugReport'),preview=form.querySelector('img'),status=form.querySelector('[role="status"]')
  const note=form.querySelector('textarea'),include=form.querySelector('input'),submit=form.querySelector('button')
  screenshot.then(image=>{
    if(!form.isConnected)return
    if(image){
      preview.src=image
      preview.hidden=!include.checked
      include.onchange=()=>{preview.hidden=!include.checked}
    }else{
      include.checked=false;include.disabled=true
      status.textContent='Snímek se nepodařilo pořídit. Hlášení můžeš poslat bez něj.'
    }
  })
  form.onsubmit=async event=>{
    event.preventDefault()
    if(submit.disabled)return
    const message=note.value.trim()
    if(!message){note.focus();return}
    submit.disabled=true
    const image=include.checked?await screenshot:false
    if(!form.isConnected)return
    status.textContent='Odesílám hlášení…'
    const sent=await sendBugReport(message,image)
    if(!form.isConnected)return
    status.textContent=sent?'Hlášení bylo odesláno.':'Hlášení se nepodařilo odeslat.'
    if(sent){note.disabled=true;include.disabled=true}
    else submit.disabled=false
  }
}
function help(){
  origin=page
  show('help',`<div class="padded">
    ${over('Průvodce výpravou')}${heading('Jak hrát')}
    <p>Nasbírej aspoň šest jedlých hub a vrať se k rozcestníku U Tří smrků. I po splnění výpravy můžeš sbírat dál, jak dlouho chceš.</p>
    ${mobile?'':'<p>V lese se rozhlížej pohybem myši. Namiř tečku na houbu a klikni levým tlačítkem. Esc uvolní myš a otevře pauzu. Mezerníkem spustíš nebo zastavíš chůzi podle šipky.</p>'}
    <div class="keys">
      <div><kbd>WASD</kbd> Chůze</div><div><kbd>E</kbd> Prozkoumat</div>
      <div><kbd>Shift</kbd> Zrychlit</div><div><kbd>C</kbd> Dřep</div>
      <div><kbd>B</kbd> Košík</div><div><kbd>H</kbd> Atlas hub</div>
      <div><kbd>M</kbd> Mapa</div><div><kbd>R</kbd> Najít houbu</div>
      <div><kbd>P</kbd> Fotorežim</div><div><kbd>Esc</kbd> Pauza</div>
    </div>
    ${warn()}
    <details class="birdCredits">
      <summary>Hlasy ptáků</summary>
      <p>Hlasy <a href="https://commons.wikimedia.org/wiki/File:Blackbird_(Turdus_merula)_alarm_calls_-_Oslo,_Norway_2020-11-13.mp3" target="_blank" rel="noopener noreferrer">kosa</a>
      a <a href="https://commons.wikimedia.org/wiki/File:Eurasian_Jay_(Garrulus_glandarius)_-_Oslo,_Norway_2020-11-14.mp3" target="_blank" rel="noopener noreferrer">sojky</a>
      nahrál Ryan Hodnett v Oslu v roce 2020. Nahrávky jsme zkrátili, upravili filtry a doplnili o zvuky křídel. Původní i upravené nahrávky jsou pod licencí
      <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.</p>
      <p><a href="https://commons.wikimedia.org/wiki/File:Black_woodpecker_Dryocopus_martius_female_drumming.ogg" target="_blank" rel="noopener noreferrer">Bubnování datla černého</a>
      nahrál na Slovensku Alexander Kürthy (SanoAK). Nahrávku jsme zkrátili, upravili filtry a doplnili o prostorové odrazy. Původní i upravená stopa jsou pod licencí
      <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.</p>
    </details>
    ${button('close','Zpět','primary')}
  </div>`,'medium')
}
function atlasForms(id,condition){
  const forms=['normal','young','slug']
  if(id==='babka'||id==='hnedy')forms.push('mold')
  return `<div class="variants" role="group" aria-label="Podoby houby">${forms.map(form=>
    `<button data-do="variant" data-value="${id}/${form}" aria-pressed="${form===condition}">${conditions[form].name}</button>`
  ).join('')}</div>`
}
function viewer({forms='',zoom=true}={}){
  const hint=forms?'Modelem otáčej tažením. Šipkami vlevo a vpravo přepínej druhy.':'Otáčej modelem tažením nebo šipkami.'
  return `<div class="model"><div class="specimen" tabindex="0" role="img" aria-label="${hint}"></div>
  ${zoom?'<div class="zoom"><button data-minus aria-label="Oddálit">−</button><button data-plus aria-label="Přiblížit">+</button></div>':''}
  <button class="flip" data-flip>${icon('rotate')}<span>Pod kloboukem</span></button>${forms}</div>`
}
// A player can close the dialog or turn the page while the module loads.
async function mountPanel(box,module,draw){
  try{
    const tools=await module
    if(box.isConnected)draw(tools)
  }catch(e){
    console.error(e)
    if(box.isConnected)tell('Zobrazení se nepodařilo načíst. Zkus to znovu.')
  }
}
function mountModel(id,v=0,condition="normal",picked=false){
  const box=$('.model')
  mountPanel(box,import('./specimen.js'),({attachViewer})=>{
    try{updateViewer=attachViewer(box,id,v,condition,picked,page==='inspect'?findPose:undefined)}
    catch(e){console.error(e);box.innerHTML='<p>K zobrazení modelu je potřeba WebGL 2.</p>'}
  })
}
function atlas(){
  record('feature_used',{feature:'atlas'})
  origin=page
  atlasEntry(0)
}
function atlasEntry(index){
  atlasIndex=(index+species.length)%species.length
  detail(species[atlasIndex].id)
}
// Keep the full entry visible. Use the largest spacing that fits the page
// and reduce text size only if the tightest layout still needs more room.
function fitAtlasPage(){
  const leaf=sheet.querySelector('.description')
  if(!modal.open||!leaf)return
  const fits=()=>leaf.scrollHeight<=leaf.clientHeight+1&&modal.scrollHeight<=modal.clientHeight+1
  const spacing=value=>leaf.style.setProperty('--air',value)
  leaf.style.removeProperty('--size')
  spacing(1)
  if(fits())return
  spacing(0)
  if(!fits()){
    const initial=parseFloat(getComputedStyle(leaf).fontSize)
    for(let size=initial-.5;size>=11.5;size-=.5){
      leaf.style.setProperty('--size',size+'px')
      if(fits())break
    }
  }
  let low=0,high=1
  for(let i=0;i<5;i++){
    const mid=(low+high)/2
    spacing(mid)
    if(fits())low=mid
    else high=mid
  }
  spacing(low)
}
let atlasFrame
function refitAtlas(){
  if(page!=='atlas'&&page!=='detail')return
  cancelAnimationFrame(atlasFrame)
  atlasFrame=requestAnimationFrame(fitAtlasPage)
}
window.addEventListener('resize',refitAtlas)
document.fonts.addEventListener('loadingdone',refitAtlas)
function detail(id,condition='normal',find=null){
  const s=byId[id]
  const label=find?'Nález':'Atlas hub'
  const variant=condition==='mold'?'<span class="badge poison">Napadená · nesbírat</span>':condition==='young'&&s.kind==='jedlá'?'<span class="badge bitter">Nechat dorůst</span>':badge(s)
  const nav=find?button('close','Zpět k nálezu','outline'):`<div class="pager">
    <button data-do="prev" ${species.length<2?'disabled':''} aria-label="Předchozí druh" aria-keyshortcuts="ArrowLeft">${icon('prev')}</button>
    <span>${atlasIndex+1} / ${species.length}</span>
    <button data-do="next" ${species.length<2?'disabled':''} aria-label="Další druh" aria-keyshortcuts="ArrowRight">${icon('next')}</button>
  </div>`
  const note=conditions[condition].note
  const warning=id==='babka'&&condition==='mold'?'':s.caution
  show(find?'detail':'atlas',`${viewer({forms:find?'':atlasForms(id,condition)})}<section class="leaf description">
    <div class="prose">
      <header>${over(label,'book')}</header>
      <div class="caption">
        ${heading(s.name)}
        <div class="latin">${s.latin} ${variant}</div>
      </div>
      <p class="keyTrait">${s.summary}</p>
      ${nav}
    </div>
    <div class="fields">
      <section class="field">
        <h3 class="eyebrow">Výskyt</h3>
        <p><strong>${dates(s)}</strong> · ${s.habitat}</p>
      </section>
      <section class="field">
        <h3 class="eyebrow">Na co si dát pozor</h3>
        <p>${note?'<span class="observation">'+note+'</span> ':''}${warning}</p>
      </section>
    </div>
    <footer class="credits">
      <p class="source">${bookLink(s)}${condition==='mold'?' · <a target="_blank" rel="noopener noreferrer" href="https://www.myko.cz/myko-atlas/Hypomyces-chrysospermus/">Nedohub zlatovýtrusý</a>':''}</p>
      <p class="safety">Skutečné houby podle hry neurčuj.</p>
    </footer>
  </section>`)
  fitAtlasPage()
  mountModel(id,find?.variant??(condition==='normal'?0:391),condition,find?.taken)
}
function choices(s){
  const families=[['smrk','hnedy','zluc','klouzek','babka'],['liska','liskovka','kremenac'],['tygrovana','zelena','cervena','bedla'],['kremenac','kozak','hnedy','smrk']]
  const a=families.findLast(f=>f.includes(s.id)&&!(s.id==='smrk'||s.id==='hnedy'))||families[0]
  const order=l=>l.map(k=>[k,Math.random()]).sort((a,b)=>a[1]-b[1]).map(e=>e[0])
  return order([s.id,...order(a.filter(id=>id!==s.id)).slice(0,2)])
}
function inspect(){
  const s=byId[chosen.id],answer=trip.answers[chosen.index],edible=collectible(chosen)
  let content
  if(!answer){
    const options=choices(s).map(id=>menuItem('guess',byId[id].name,null,id))
    content=`${over(under[chosen.host])}${heading('Poznáš ji?')}
      <div class="menuList answers">${options.join('')}</div>
      <div class="row menuLinks">
        ${button('guess',icon('help')+'Nevím','textBtn','?')}
        <button class="textBtn" data-do="clue" aria-expanded="false" aria-controls="clue">${icon('leaf')}<span>Nápověda</span></button>
      </div>
      <p id="clue" hidden>Hledej ${s.feature}.</p>`
  }else{
    const wrong=answer!=='?'&&answer!==s.id
    const young=chosen.condition==='young'&&s.kind==='jedlá'
    const verdict=wrong?over('Jiný druh','look')
      :young?over('Mladá plodnice','leaf')
      :answer==='?'?over('Podle atlasu','book'):over('Správně','check')
    const reason=chosen.condition==='mold'?'Napadená nedohubem · nesbírat'
      :young?'Nech ji ještě dorůst.'
      :edible?'Jedlá':s.kind
    content=`${verdict}${heading(s.name)}
      <p class="meta ${edible?'':'stay'}">${reason}</p>
      ${wrong?`<p class="comparison">${byId[answer].name} má ${byId[answer].feature}. Tady hledej ${s.feature}.</p>`:''}
      <div class="row decisions">
        ${edible?button('pick',icon('basket')+'Do košíku','primary'):button('resume','Zpět do lesa '+icon('arrow'),'primary')}
      </div>
      <div class="row menuLinks">
        ${edible?button('resume',icon('steps')+'Nechat v lese','textBtn'):''}
        ${button('readFind',icon('book')+'Atlas hub','textBtn')}
      </div>`
  }
  // Keep the player's view of the cap while revealing the answer.
  if(page==='inspect'){
    $('.trailText').innerHTML=content
    focusHeading()
  }else{
    show('inspect',`<section class="trailText">${content}</section>${viewer({zoom:false})}`,'paired')
    mountModel(chosen.id,chosen.variant,chosen.condition)
  }
}
function guess(value){
  if(chosen.index in trip.answers)return
  trip.answers[chosen.index]=value;focus=null
  record('mushroom_answered',{species:chosen.id,guess:value})
  if(!history.seen.includes(chosen.id)){
    history.seen.push(chosen.id);store('history',history)
    if(history.seen.length===species.length)record('atlas_completed')
  }
  save();inspect()
}
function pick(){
  if(!chosen||chosen.taken||!collectible(chosen)||!(chosen.index in trip.answers))return
  if(actionTime)return
  modal.close();sheet.replaceChildren();page='';updateViewer=()=>{};resetInputs()
  lockMouse()
  forest.classList.add('picking')
  view.beginPick(chosen,player)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const duration=reduced?350:3270,rate=!reduced&&slowPick?1/3:1
  actionTime={last:performance.now(),elapsed:0,duration,rate,voice:harvestVoice(duration/1000,rate)}
}
function completePick(){
  actionTime.voice.stop()
  clock+=Math.min(actionTime.elapsed,actionTime.duration)/1000
  view.endPick();forest.classList.remove('picking')
  actionTime=null
  trip.basket.push(chosen.index);chosen.taken=true
  record('mushroom_picked',{species:chosen.id,weight_g:chosen.weight,count:trip.basket.length,...checkpoint(trip)})
  if(trip.basket.length===GOAL)performanceEvent('track','expedition_goal_reached',{month:trip.month})
  if(guide===chosen)guide=null
  scoreUntil=clock+2
  updateScore();save();close(false);mouseHint();render(0)
}
function basket(){
  record('feature_used',{feature:'basket'})
  origin=page
  const picked=trip.basket.map(i=>world.finds[i]),n=picked.length
  show('basket',`<section class="trailText">
    ${over('Na výpravě','basket')}${heading('Můj košík')}
    <p class="meta">${basketCount()} · ${weight(total())}</p>
    ${n?'':'<p>První houby hledej pod smrky vlevo od cesty.</p>'}
    <div class="row decisions">${button('close',origin==='pause'?'Zpět do pauzy':'Zpět do lesa','primary')}</div>
  </section><div class="wickerView">
    <canvas id="wicker" aria-label="Košík s úlovky. Táhni pro otočení, dvojklikem obnov pohled."></canvas>
    ${n>12?'<small>V košíku vidíš posledních 12 nálezů.</small>':''}
  </div>`,'paired')
  const canvas=$('#wicker')
  mountPanel(canvas,import('./basket.js'),({mountBasket})=>{releaseBasket=mountBasket(canvas,picked)})
}
function map(){
  record('feature_used',{feature:'map'})
  origin=page
  const searching=guide&&guide!==sign
  const bearing=['S','SV','V','JV','J','JZ','Z','SZ'][(Math.round(player.yaw*4/Math.PI)%8+8)%8]
  show('map',`<div class="mapPage"><canvas id="chart" aria-label="Poloha hráče, výchozí rozcestník a hlavní porosty"></canvas></div>
  <section class="leaf map">
    ${over(months[trip.month]+' · směr '+bearing,'pin')}
    ${heading(district(player.x,player.z))}
    <div class="legend"><span>Ty</span><span>U Tří smrků</span>${searching?'<span>Nález</span>':''}</div>
    <div class="row decisions">
      ${!returnDue()?button('mapguide',searching?icon('close')+'Skrýt šipku':icon('look')+'Najít houbu','textBtn'):''}
      ${button('return',icon('compass')+'Zpět k rozcestníku','textBtn')}
    </div>
  </section>`)
  const chart=$('#chart')
  mountPanel(chart,import('./map.js'),({drawMap})=>drawMap(chart,world,player,guide))
}
function chooseMonth(){
  origin=page
  const completed=history.completedMonths??[]
  show('month',`<div class="padded">
    ${over('Nová výprava')}${heading('Kdy vyrazíš?')}
    ${completed.length?`<p class="monthProgress">${icon('check')} Splněné měsíce</p>`:''}
    <div class="monthGrid" role="radiogroup" aria-label="Měsíc výpravy">${months.slice(6,12).map((m,i)=>{
      const month=i+6
      const count=species.filter(s=>s.months[0]<=month&&s.months[1]>=month).length
      const done=completed.includes(month)
      return `<label><input type="radio" name="month" value="${month}" ${month===9?'checked':''}>${m}<small>${count} druhů</small>${done?`<span class="monthCheck" role="img" aria-label="Splněno">${icon('check')}</span>`:''}</label>`
    }).join('')}</div>
    ${saved?'<p class="caution">Nová výprava nahradí rozehranou.</p>':''}
    <div class="row decisions">
      ${button('new',saved?'Nahradit a vyrazit':'Vyrazit','primary')}
      ${button('close','Zpět','textBtn')}
    </div>
  </div>`,'narrow')
}
function finish(){
  const answers=Object.entries(trip.answers),correct=answers.filter(([id,answer])=>world.finds[id].id===answer).length
  const largest=trip.basket.map(i=>world.finds[i]).sort((a,b)=>b.weight-a.weight)[0]
  if(!trip.done){
    if(finishTrip(trip,history,total(),largest.weight)){
      record('expedition_completed',{count:trip.basket.length,weight_g:total(),...checkpoint(trip)})
      endPerformanceTrip(true)
    }
    store('history',history);store('trip',null);saved=null
  }
  show('finish',`<section class="trailText">
    ${over('U Tří smrků · '+months[trip.month],'check')}${heading('Výprava splněna')}
    <p class="meta">${trip.basket.length} hub · ${weight(total())}</p>
    <div class="results">
      <span>Správně určeno <b>${correct} z ${answers.length}</b></span>
      <span>Druhů v atlasu <b>${history.seen.length} z ${species.length}</b></span>
      <span>Největší úlovek · ${byId[largest.id].name} <b>${weight(largest.weight)}</b></span>
      <span>Nejlepší košík <b>${weight(history.record)}</b></span>
      <span>Hotové výpravy <b>${history.trips}</b></span>
    </div>
  </section>
  <div class="tripChoices">
    ${button('continueTrip',icon('basket')+'<strong>Sbírat dál</strong>'+icon('arrow'),'primary')}
    ${button('month',icon('tree')+'<strong>Nová výprava</strong>'+icon('arrow'),'primary')}
    ${homeButton()}
  </div>`,'single',false)
}
function more(action,value){
  switch(action){
    case 'variant':{
      const scroll=$('.description').scrollTop,bookScroll=modal.scrollTop
      detail(...value.split('/'))
      $('.description').scrollTop=scroll;modal.scrollTop=bookScroll
      $('.variants [aria-pressed=true]')?.focus({preventScroll:true})
      break
    }
    case 'prev':atlasEntry(atlasIndex-1);break
    case 'next':atlasEntry(atlasIndex+1);break
    case 'readFind':record('feature_used',{feature:'atlas'});detail(chosen.id,chosen.condition,chosen);break
    case 'clue':{
      const section=$('#clue'),toggle=sheet.querySelector('[data-do="clue"]')
      section.hidden=!section.hidden
      toggle.setAttribute('aria-expanded',String(!section.hidden))
      toggle.querySelector('span').textContent=section.hidden?'Nápověda':'Skrýt nápovědu'
      break
    }
    case 'return':
      close();scoreUntil=0;guide=sign
      if(distance(sign,player)<finishRadius)tell('Jsi u rozcestníku U Tří smrků.')
      else walkTo(sign)
      break
    case 'guess':guess(value);break
    case 'pick':pick();break
    case 'continueTrip':
      continueTrip(trip)
      guide=null;focus=null;scoreUntil=0
      close();updateScore();save();render(0)
      break
    case 'month':chooseMonth();break
    case 'new':begin(null,+$('.monthGrid input:checked').value);break
    case 'mapguide':close();if(guide===sign)guide=null;guideToFind();break
  }
}
