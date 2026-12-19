import {livingTitle} from './title.js'
import {reach} from './aim.js'
import {mountBasket} from './basket.js'
import {walkPath,obstacles,relativeBearing} from './walk.js'
import {icon,setupIcons} from './icons.js'
import {windAt} from './wind.js'
import {sound,isPlaying,step,chime,slice,setWind} from './audio.js'
const $=q=>document.querySelector(q)
setupIcons()
import {conditions,collectible,byId,generate,start,sign,distance,elevation,GOAL,radius,district,months,under} from './ecology.js'
import {species} from './atlas.js'
import {makeForest,preload} from './forest.js'
const home=$('#home'),forest=$('#forest'),canvas=$('#world'),loading=$('#loading'),modal=$('#dialog'),sheet=$('#sheet')
let world,view,player,running=false,muted=false,trip,history,guide=null,focus=null,chosen=null
let releaseBasket=null
function clearBasket(){releaseBasket?.();releaseBasket=null}
let page='',updateViewer=()=>{},actionTime=null
let route=null, barriers=[],scoreUntil=0
let previous=0,clock=0,quality=1,frames=0,frameTime=0,stepDistance=0,noticeTimer,saveDelay=0
let keys=new Set(),stick={x:0,y:0},drag,movingTouch,duck=false
const slowPick=new URLSearchParams(location.search).has('zpomalenySber')
const finishRadius=3.15
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const total=()=>trip.basket.reduce((sum,id)=>sum+world.finds[id].weight,0)
const weight=n=>n<1000?n+' g':(n/1000).toLocaleString('cs-CZ',{maximumFractionDigits:3})+' kg'
function load(k,def){try{return JSON.parse(localStorage.getItem('vyprava3-'+k))??def}catch{return def}}
function store(k,value){try{localStorage.setItem('vyprava3-'+k,JSON.stringify(value))}catch{}}
history=load('history',{seen:[],record:0,trips:0,biggest:0})
let saved=load('trip',null)
muted=load('muted',false)
function save(){
  if(!world||!trip||trip.done)return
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
  $('.start').title=saved?'Pokračovat v lese':''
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
  keys.clear();route=null;stick.x=stick.y=0;drag=movingTouch=null
  $('#joystick div').style.transform=''
  canvas.classList.remove('dragging')
}
function close(){
  clearBasket()
  page='';updateViewer=()=>{}
  modal.close();sheet.replaceChildren();resetInputs()
  if(!forest.hidden && !trip.done){running=true;previous=performance.now()}
}
function goHome(){
  save();running=false;forest.hidden=true;home.hidden=false
  close();title.enter();updateButtons();$('#notice').hidden=true
}
async function begin(resume,month=9){
  if(!loading.hidden||actionTime)return
  clearBasket()
  running=false;modal.close();loading.hidden=false;page='';updateViewer=()=>{}
  $('#notice').hidden=true
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  try{
    trip=resume||{seed:Math.floor(Math.random()*2147483647),month,basket:[],answers:{},elapsed:0,stands:2}
    // Keep the original obstacles around a returning player's saved position.
    world=generate(trip.seed,trip.month,trip.stands??1)
    barriers=obstacles(world)
    for(const id of trip.basket)world.finds[id].taken=true
    view?.dispose();view=null;actionTime=null
    view=await makeForest(canvas,world)
    barriers.push(...view.obstacles)
    player={...start,yaw:-.065,pitch:-.274,...trip.player}
    player.y=elevation(player.x,player.z)+1.32
    forest.classList.remove('photo')
    duck=false;$('#duck').classList.remove('active')
    guide=null;focus=null;resetInputs();clock=0;frames=0;frameTime=0;quality=1
    scoreUntil=0
    home.hidden=true;forest.hidden=false;loading.hidden=true
    updateScore();running=true;previous=performance.now()
    render(0)
  }catch(e){
    console.error(e);loading.hidden=true;home.hidden=false;forest.hidden=true;running=false
    tell('Les se nepodařilo načíst. Ověř připojení a podporu WebGL 2 v prohlížeči.',7500)
  }
}
function updateScore(){
  const n=trip.basket.length
  $('#score').textContent=n<=GOAL?n+' ze '+GOAL:n+' hub'
  if(n>=GOAL)guide=sign
}
const action=$('#action'),reticle=$('#reticle'),waypoint=$('#waypoint'),pack=$('#loadpack')
function projectAction(){
  const atSign=trip.basket.length>=GOAL&&distance(sign,player)<finishRadius
  const selected=player.photo?null:view.target()??(atSign?sign:null)
  if(focus===selected&&action.hidden===!selected)return
  focus=selected
  reticle.classList.toggle('onFruit',!!focus&&focus!==sign)
  action.hidden=!focus
  action.classList.toggle('finish',focus===sign)
  action.setAttribute('aria-label',focus===sign?'Dokončit výpravu':'Prozkoumat houbu')
}
function updateNav(){
  if(guide&&guide!==sign&&(guide.taken||guide.index in trip.answers&&!route))guide=null
  if(guide===sign&&!route&&trip.basket.length<GOAL&&distance(sign,player)<finishRadius)guide=null
  // A detour to another mushroom must not lose the way home.
  if(!guide&&trip.basket.length>=GOAL)guide=sign
  const showScore=clock<scoreUntil&&focus!==sign&&!route
  const showGuide=!!guide&&!showScore&&(guide!==sign||distance(sign,player)>=finishRadius)
  if(pack.hidden===showScore)pack.hidden=!showScore
  if(waypoint.hidden===showGuide)waypoint.hidden=!showGuide
  if(waypoint.hidden)return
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
  setWind(player.photo?0:wind)
  view.render(player,time,resolution,progress,wind)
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
    stepDistance+=Math.hypot(x-player.x,z-player.z)
    if(stepDistance>=.94){step();stepDistance=0}
  }
  player.y+=(elevation(player.x,player.z)+(duck?.55:1.32)-player.y)*Math.min(1,dt*12)
  trip.elapsed+=dt;clock+=dt
  drawForest(clock,quality)
  projectAction();updateNav()
  if((saveDelay+=dt)>2){saveDelay=0;save()}
}
const title=livingTitle($('#living'),load,store)
function animate(now){
  requestAnimationFrame(animate)
  const menu=!home.hidden&&loading.hidden
  const gust=menu&&!modal.open?windAt(now*.001):0
  title.frame(now,menu,modal.open,gust)
  if(!actionTime&&!running)setWind(gust)
  if(actionTime){
    actionTime.elapsed+=Math.max(0,Math.min(58,now-actionTime.last))*actionTime.rate
    actionTime.last=now
    const t=Math.min(1,actionTime.elapsed/actionTime.duration)
    if(t>=.483&&!actionTime.cut){slice();actionTime.cut=true}
    drawForest(clock+t*actionTime.duration/1000,quality,t)
    if(t>=1)completePick()
  }else if(running){
    const dt=(now-previous)/1000;previous=now
    if(dt<.3&&dt>.001){frameTime+=dt;frames++}
    if(frames>=60){
      if(new URLSearchParams(location.search).has('statistika')){
        let output=document.getElementById('mereni')
        if(!output){
          output=document.createElement('output');output.id='mereni'
          output.style.cssText='position:fixed;top:15%;left:2%;background:#000c;color:white;padding:6px;z-index:20;pointer-events:none'
          document.body.append(output)
        }
        output.textContent=Math.round(frames/frameTime)+' sn./s · '+Math.round(quality*100)+' %'
      }
      if(frameTime>2.25&&quality>.69)quality*=.83
      frames=0;frameTime=0
    }
    render(clamp(dt,0,.09))
  }else if(modal.open)updateViewer(now)
}
requestAnimationFrame(animate)
function act(item=focus){
  if(item===sign&&trip.basket.length>=GOAL){finish();return}
  if(!item||item.taken){tell('Přijdi blíž a namiř bílou tečku na houbu.',1900);return}
  chosen=item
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
  if(trip.basket.length>=GOAL){
    route=null;guide=sign
    if(distance(sign,player)<finishRadius)tell('Jsi u rozcestníku. Výpravu můžeš dokončit.')
    return
  }
  if(guide){guide=null;route=null;return}
  guide=world.finds.filter(f=>!f.taken&&!(f.index in trip.answers)).sort((a,b)=>distance(a,player)-distance(b,player))[0]
  if(!guide)guide=world.finds.find(f=>!f.taken&&collectible(f))
  if(guide)tell('Rozhlédni se '+under[guide.host]+'. Sleduj zlatou šipku.')
}
function photoMode(on){
  if(page==='pause'||page==='settings')close()
  resetInputs()
  forest.classList.toggle('photo',on)
  player.photo=on
  player.zoom=1
  if(on)tell(matchMedia('(pointer:coarse)').matches?'Tažením se rozhlížej. Klepnutím se vrátíš do hry.':'Kolečko přiblíží obraz · Enter uloží snímek · P ukončí focení',2650)
  else $('#notice').hidden=true
}
canvas.addEventListener('wheel',e=>{
  if(!running||!player.photo||e.ctrlKey||e.metaKey)return
  e.preventDefault()
  player.zoom=clamp(player.zoom*Math.exp(-.00195*e.deltaY),1,4.2)
},{passive:false})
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
canvas.addEventListener('pointerdown',e=>{
  if(!running||drag||e.button!==0)return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,fromX:e.clientX,fromY:e.clientY}
  canvas.setPointerCapture(e.pointerId);canvas.classList.add('dragging')
})
canvas.addEventListener('pointermove',e=>{
  if(!running||e.pointerId!==drag?.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  player.yaw-=dx*(e.pointerType==='touch'?.0061:.0048)/(player.zoom||1)
  player.pitch=clamp(player.pitch+dy*.0045/(player.zoom||1),-1.47,1.56)
  drag.x=e.clientX;drag.y=e.clientY
})
canvas.addEventListener('pointerup',e=>{
  if(!running||drag?.id!==e.pointerId)return
  const tap=Math.hypot(e.clientX-drag.fromX,e.clientY-drag.fromY)<6
  drag=null;canvas.classList.remove('dragging')
  if(!tap)return
  if(player.photo){photoMode(false);return}
  const bounds=canvas.getBoundingClientRect()
  const target=view.target((e.clientX-bounds.left)/bounds.width*2-1,1-(e.clientY-bounds.top)/bounds.height*2,8)
  if(!target)return
  if(distance(target,player)>reach){guide=target;walkTo(target);return}
  act(target)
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
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||!loading.hidden)return
  if(!e.repeat&&!muted&&!isPlaying()&&!e.target.closest?.('[data-do="sound"]'))syncSound(true)
  if(modal.open&&!e.repeat){
    if(page==='inspect'&&/^Digit[123]$/.test(e.code)){
      const answer=sheet.querySelectorAll('.answers button')[Number(e.code.at(-1))-1]
      if(answer){e.preventDefault();answer.click()}
    }
    if(page==='pause'){
      const key={KeyB:'basket',KeyH:'atlas',KeyM:'map',KeyP:'photo',KeyR:'guide'}[e.code]
      if(key){e.preventDefault();dispatch(key)}
    }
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
  const choice={Tab:'pause',KeyP:'photo',KeyE:'act',KeyC:'duck',KeyM:'map',KeyH:'atlas',KeyR:'guide',Escape:'pause',KeyB:'basket'}[e.code]
  if(choice){e.preventDefault();dispatch(choice)}
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',resetInputs)
document.addEventListener('visibilitychange',()=>{
  syncSound()
  updateButtons()
  if(document.hidden){if(actionTime)completePick();save();if(running)pause()}
})
window.addEventListener('pagehide',save)
function dispatch(action,value){
  switch(action){
    case 'start':begin(saved);break
    case 'sound':muted=isPlaying();store('muted',muted);syncSound(true);updateButtons();break
    case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>tell('Prohlížeč nepovolil celou obrazovku.'));break
    case 'photo':photoMode(true);break
    case 'duck':crouch();break
    case 'guide':if(page==='pause'||page==='settings')close();guideToFind();break
    case 'walk':walkTo(guide);break
    case 'act':act();break
    case 'pause':pause();break
    case 'home':goHome();break
    case 'close':back();break
    case 'resume':close();break
    case 'help':help();break
    case 'atlas':atlas();break
    case 'map':map();break
    case 'basket':basket();break
    default:more(action,value)
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]')
  if(actionTime)return
  if(b?.dataset.do!=='sound'&&!muted&&!isPlaying())syncSound(true)
  if(b)dispatch(b.dataset.do,b.dataset.value)
})
preload()
import {thumbnail,attachViewer} from './specimen.js'
import {drawMap} from './map.js'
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
const over=(label,symbol)=>`<div class="eyebrow">${symbol?icon(symbol):$('.titleBlock .blaze').outerHTML}${label}</div>`
const menuItem=(action,label,symbol,key='')=>button(action,icon(symbol)+label+(key?'<small>'+key+'</small>':''),'menuItem')
let origin='',detailOrigin='',scrollAt=0
let atlasIndex=0
const journalPages=new Set(['atlas','detail','map'])

function show(name,content,size='',canClose=true){
  clearBasket()
  if(running)save()
  running=false;resetInputs();page=name;updateViewer=()=>{}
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
  if(page==='detail'){
    if(detailOrigin==='inspect')inspect()
    else{basket(true);$('.contents').scrollTop=scrollAt}
    return
  }
  if(page==='month'){if(trip?.done)finish();else settings();return}
  if(page==='settings'){pause();return}
  if(page==='help'&&origin==='settings'){settings();return}
  if(['atlas','map','basket'].includes(page)&&origin==='pause'){pause();return}
  close()
}
function pause(){
  if(player.photo)photoMode(false)
  const place=district(player.x,player.z)+' · '+months[trip.month]
  show('pause',`<section class="trailText">
    ${over(place)}${heading('Pauza')}
    <div class="menuList">
      ${menuItem('basket','Košík','basket','B')}
      ${menuItem('atlas','Atlas hub','book','H')}
      ${menuItem('map','Mapa','map','M')}
      ${menuItem('settings','Nastavení','settings')}
    </div>
    <div class="row decisions">${button('resume','Pokračovat '+icon('arrow'),'primary')}</div>
  </section>`,'single')
}
function settings(){
  show('settings',`<section class="trailText">
    ${over('Pauza')}${heading('Nastavení')}
    <div class="menuList">
      ${menuItem('photo','Fotorežim','look','P')}
      ${menuItem('guide',trip.basket.length>=GOAL?'Směr zpět':guide?'Skrýt šipku':'Najít houbu','compass','R')}
      ${menuItem('help','Jak hrát','help')}
      ${menuItem('month','Nová výprava','tree')}
      ${menuItem('home','Uložit a vrátit se do menu','steps')}
    </div>
    <div class="row decisions">${button('close','Zpět','primary')}<button data-do="sound"></button><button data-do="full"></button></div>
  </section>`,'single')
  updateButtons()
}
function help(){
  origin=page
  show('help',`<div class="padded">
    ${over('Průvodce výpravou')}
    ${heading('Jak hrát')}
    <p>Najdi <strong>šest jedlých hub</strong> a vrať se k rozcestníku U Tří smrků. Na cestu máš tolik času, kolik chceš.</p>
    <div class="tips">
      <section>${icon('tree')}<div><h3>Všímej si stromů</h3><p>Kozák potřebuje břízu, klouzek borovici. V atlasu se dozvíš, kde a kdy který druh hledat. Jiný měsíc vybereš v pauze přes Nastavení a Novou výpravu.</p></div></section>
      <section>${icon('look')}<div><h3>Prohlédni si nález</h3><p>Namiř bílou tečku na houbu. Až se změní v kroužek, stiskni E. Můžeš také kliknout přímo na klobouk či třeň. V detailu ji otoč, prohlédni si třeň i spodek klobouku a zkus určit druh. Volbou „Do košíku“ ji odřízneš nožem. Mladé a napadené plodnice nech v lese. Nejedlé i jedovaté houby se ti zapíšou do atlasu.</p></div></section>
    </div>
    <h3>Ovládání</h3>
    <div class="keys">
      <div><kbd>WASD</kbd> Chůze</div><div><kbd>Shift</kbd> Rychlá chůze</div>
      <div><kbd>C</kbd> Dřep s nožem</div><div><kbd>E</kbd> Prozkoumat</div>
      <div><kbd>M</kbd> Mapa</div><div><kbd>H</kbd> Atlas hub</div>
      <div><kbd>R</kbd> Nápověda</div><div><kbd>B</kbd> Košík</div>
      <div><kbd>Tab</kbd> Nabídka</div><div><kbd>Esc</kbd> Pauza</div><div><kbd>P</kbd> Fotorežim</div>
    </div>
    <p>Ve fotorežimu skryješ ovládání. Kolečkem přiblížíš scénu a klávesou Enter uložíš snímek. Klepnutím do obrazu nebo klávesou P se vrátíš do hry.</p>
    <p>Rozhlížej se tažením nebo šipkami. Na telefonu se pohybuj páčkou vlevo a pohled měň druhým prstem. V nastavení zvol „Najít houbu“ nebo stiskni R. Zlatá šipka ukazuje směr k nálezu, po šesté houbě k rozcestníku. Klepnutím na šipku spustíš automatickou chůzi. Chůzi můžeš kdykoli přerušit.</p>
    ${warn()}
    ${button('close','Rozumím','primary')}
  </div>`,'medium')
}
function atlasForms(id,condition){
  const forms=['normal','young','slug']
  if(id==='babka'||id==='hnedy')forms.push('mold')
  return `<div class="variants" role="group" aria-label="Podoby houby">${forms.map(form=>
    `<button data-do="variant" data-value="${id}/${form}" aria-pressed="${form===condition}">${conditions[form].name}</button>`
  ).join('')}</div>`
}
function viewer(forms=''){
  return `<div class="model"><div class="specimen" tabindex="0" role="img" aria-label="Otáčej modelem tažením nebo šipkami."></div>
  <div class="zoom"><button data-minus aria-label="Oddálit">−</button><button data-plus aria-label="Přiblížit">+</button></div>
  <button class="flip" data-flip>${icon('rotate')}<span>Pod kloboukem</span></button>${forms}</div>`
}
function mountModel(id,v=0,condition="normal",picked=false){
  try{updateViewer=attachViewer($('.model'),id,v,condition,picked,page==='inspect'?.85:1)}
  catch(e){console.error(e);$('.model').innerHTML='<p>K zobrazení modelu je potřeba WebGL 2.</p>'}
}
function atlas(){
  origin=page
  atlasEntry(0)
}
function atlasEntry(index){
  atlasIndex=(index+species.length)%species.length
  detail(species[atlasIndex].id)
}
function fillImages(){
  const list=Array.from(sheet.querySelectorAll('[data-model]'))
  function next(){
    const el=list.shift()
    if(!el?.isConnected)return
    try{
      const img=new Image(),f=el.hasAttribute('data-find')?world.finds[el.dataset.find]:null
      img.alt='';img.src=thumbnail(el.dataset.model,f?.variant,f?.condition,f?.taken);el.appendChild(img)
    }
    catch{el.textContent=''}
    if(list.length)requestAnimationFrame(next)
  }
  requestAnimationFrame(next)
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
  const label=find?(find.taken?'Z košíku':'Nález')+' · '+weight(find.weight):'Atlas hub'
  const variant=condition==='mold'?'<span class="badge poison">Napadená · nesbírat</span>':condition==='young'&&s.kind==='jedlá'?'<span class="badge bitter">Nechat dorůst</span>':badge(s)
  const nav=find?button('close',find.taken?'Zpět ke košíku':'Zpět k nálezu','outline'):`<div class="pager">
    <button data-do="prev" ${species.length<2?'disabled':''} aria-label="Předchozí druh">${icon('prev')}</button>
    <span>${atlasIndex+1} / ${species.length}</span>
    <button data-do="next" ${species.length<2?'disabled':''} aria-label="Další druh">${icon('next')}</button>
  </div>`
  const note=conditions[condition].note
  const warning=id==='babka'&&condition==='mold'?'':s.caution
  show(find?'detail':'atlas',`${viewer(find?'':atlasForms(id,condition))}<section class="leaf description">
    <div class="prose">
      <header>${over(label,find?.taken?'basket':'book')}</header>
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
function openFind(f){
  detailOrigin=page
  scrollAt=$('.contents')?.scrollTop||0
  detail(f.id,f.condition,f)
}
function choices(s){
  const families=[['smrk','hnedy','zluc','klouzek','babka'],['liska','liskovka','kremenac'],['tygrovana','zelena','cervena','bedla'],['kremenac','kozak','hnedy','smrk']]
  const a=families.findLast(f=>f.includes(s.id)&&!(s.id==='smrk'||s.id==='hnedy'))||families[0]
  const order=l=>l.map(k=>[k,Math.random()]).sort((a,b)=>a[1]-b[1]).map(e=>e[0])
  return order([s.id,...order(a.filter(id=>id!==s.id)).slice(0,2)])
}
function inspect(){
  const s=byId[chosen.id],answer=trip.answers[chosen.index],edible=collectible(chosen)
  const context=chosen.host==='okraj'?'Na pasece':under[chosen.host]
  let content
  if(!answer){
    const options=choices(s).map((id,i)=>button('guess',`<kbd>${i+1}</kbd>${byId[id].name}`,'',id))
    content=`${over(context)}${heading('Co je to za houbu?')}
      <div class="menuList answers">${options.join('')}</div>
      <div class="row secondary">${button('guess','Nevím','textBtn','?')}
        <button data-do="clue" aria-expanded="false" aria-controls="clue">${icon('leaf')} Nápověda</button>
      </div>
      <p id="clue" hidden>${s.traits[2]}.</p>`
  }else{
    const wrong=answer!=='?'&&answer!==s.id
    const verdict=answer==='?'?over('Podle atlasu','book'):wrong?over('Jiný druh','look'):over('Správně','check')
    const reason=chosen.condition==='mold'?'Napadená nedohubem · nesbírat':chosen.condition==='young'&&s.kind==='jedlá'?'Mladá · nechat dorůst':edible?'Ve hře jedlá · '+weight(chosen.weight):s.kind
    content=`${verdict}${heading(s.name)}
      <p class="meta ${edible?'':'stay'}">${reason}</p>
      ${wrong?`<p class="comparison"><b>${byId[answer].name}</b> · ${byId[answer].traits[1]}<br><b>${s.name}</b> · ${s.traits[1]}</p>`:''}
      <div class="row decisions">
        ${edible?button('pick',icon('basket')+'Do košíku','primary'):''}
        ${button('resume',edible?'Nechat v lese':'Zpět do lesa',edible?'textBtn':'primary')}
      </div>
      ${button('readFind',icon('book')+'Atlas','textBtn readFind')}`
  }
  // Keep the player's view of the cap and zoom while revealing the answer.
  if(page==='inspect'){
    $('.trailText').innerHTML=content
    focusHeading()
  }else{
    show('inspect',`<section class="trailText">${content}</section>${viewer()}`,'paired')
    mountModel(chosen.id,chosen.variant,chosen.condition)
  }
}
function guess(value){
  if(chosen.index in trip.answers)return
  trip.answers[chosen.index]=value;focus=null
  if(!history.seen.includes(chosen.id)){history.seen.push(chosen.id);store('history',history)}
  if(value!=='?')chime(value===chosen.id)
  save();inspect()
}
function pick(){
  if(!chosen||chosen.taken||!collectible(chosen)||!(chosen.index in trip.answers))return
  if(actionTime)return
  modal.close();sheet.replaceChildren();page='';updateViewer=()=>{};resetInputs()
  forest.classList.add('picking')
  view.beginPick(chosen,player)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  actionTime={last:performance.now(),elapsed:0,duration:reduced?350:3270,rate:!reduced&&slowPick?1/3:1,cut:false}
}
function completePick(){
  clock+=Math.min(actionTime.elapsed,actionTime.duration)/1000
  view.endPick();forest.classList.remove('picking')
  actionTime=null
  trip.basket.push(chosen.index);chosen.taken=true
  if(guide===chosen)guide=null
  scoreUntil=clock+2
  chime();updateScore();save();close();render(0)
}
function basket(expanded=false){
  if(page!=='detail')origin=page
  const picked=trip.basket.map(i=>world.finds[i]),n=picked.length
  const count=n<=GOAL?n+' ze '+GOAL:n+' hub'
  show('basket',`<section class="trailText">
    ${over('Na výpravě','basket')}${heading('Můj košík')}
    <p class="meta">${count} · ${weight(total())}</p>
    ${n?`<div class="contents" id="findList" hidden></div>`:'<p>První houby hledej pod smrky vlevo od cesty.</p>'}
    <div class="row decisions">${button('resume','Zpět do lesa','primary')}
    ${n?'<button data-do="contents" aria-expanded="false" aria-controls="findList">Co je uvnitř?</button>':''}</div>
  </section><div class="wickerView">
    <canvas id="wicker" aria-label="Košík s úlovky. Táhni pro otočení, dvojklikem obnov pohled."></canvas>
    ${n>12?'<small>V košíku vidíš posledních 12 nálezů.</small>':''}
  </div>`,'paired')
  releaseBasket=mountBasket($('#wicker'),picked)
  if(expanded)toggleContents()
}
function toggleContents(){
  const list=$('.contents'),b=$('[data-do="contents"]')
  if(!list.hasChildNodes()){
    list.innerHTML=trip.basket.slice().reverse().map(i=>{
      const f=world.finds[i]
      return button('specimen',`<span class="mini" data-model="${f.id}" data-find="${i}"></span>
        <span><strong>${byId[f.id].name}</strong><small>${conditions[f.condition].name} · ${under[f.host]}</small></span><span>${weight(f.weight)}</span>`,'basketEntry',i)
    }).join('')
    fillImages()
  }
  list.hidden=!list.hidden
  b.setAttribute('aria-expanded',String(!list.hidden))
  b.textContent=list.hidden?'Co je uvnitř?':'Skrýt přehled'
}
function map(){
  origin=page
  const bearing=['S','SV','V','JV','J','JZ','Z','SZ'][(Math.round(player.yaw*4/Math.PI)%8+8)%8]
  show('map',`<div class="mapPage"><canvas id="chart" aria-label="Poloha hráče, výchozí rozcestník a hlavní porosty"></canvas></div>
  <section class="leaf map">
    ${over(months[trip.month]+' · směr '+bearing,'pin')}
    ${heading(district(player.x,player.z))}
    <div class="legend"><span>Ty</span><span>U Tří smrků</span>${guide&&guide!==sign?'<span>Nález</span>':''}</div>
    <div class="row decisions">
      ${button('return',icon('compass')+'Navést zpět','primary')}
      ${button('close','Zavřít mapu','textBtn')}
    </div>
    ${trip.basket.length<GOAL?button('mapguide',guide&&guide!==sign?'Skrýt nápovědu':'Poradit s hledáním','textBtn'):''}
  </section>`)
  drawMap($('#chart'),world,player,guide)
}
function chooseMonth(){
  show('month',`<div class="padded">
    ${over('Nová výprava')}${heading('Kdy vyrazíš?')}
    <p>Období určí, které houby můžeš potkat. Stromy i místa nálezů se při nové výpravě změní.</p>
    <div class="monthGrid">${months.slice(6,12).map((m,i)=>{
      const count=species.filter(s=>s.months[0]<=i+6&&s.months[1]>=i+6).length
      return button('new',m+'<small>'+count+' druhů</small>','outline',i+6)
    }).join('')}</div>
    ${!trip.done?'<p class="caution">Výběrem měsíce nahradíš rozehranou výpravu. Záznamy v atlasu zůstanou.</p>':''}
    ${button('close','Zpět','textBtn')}
    </div>`,'narrow')
}
function finish(){
  const answers=Object.entries(trip.answers),correct=answers.filter(([id,answer])=>world.finds[id].id===answer).length
  const largest=trip.basket.map(i=>world.finds[i]).sort((a,b)=>b.weight-a.weight)[0]
  if(!trip.done){
    trip.done=true;history.trips++;history.record=Math.max(history.record,total());history.biggest=Math.max(history.biggest,largest.weight)
    store('history',history);store('trip',null);saved=null;chime()
  }
  show('finish',`<section class="trailText">
    ${over('U Tří smrků')}${heading('Výprava splněna')}
    <p class="meta">${trip.basket.length} hub · ${weight(total())}</p>
    <div class="results" id="stats" hidden>
      <span>Správně určeno <b>${correct} z ${answers.length}</b></span>
      <span>Druhů v atlasu <b>${history.seen.length} z ${species.length}</b></span>
      <span>Největší úlovek · ${byId[largest.id].name} <b>${weight(largest.weight)}</b></span>
      <span>Nejlepší košík <b>${weight(history.record)}</b></span>
      <span>Hotové výpravy <b>${history.trips}</b></span>
    </div>
    <div class="row decisions">${button('month','Další výprava','primary')}
      <button data-do="stats" aria-expanded="false" aria-controls="stats">Výsledky</button></div>
    ${button('home','Hlavní menu','textBtn')}
  </section>`,'single',false)
}
function more(action,value){
  switch(action){
    case 'settings':settings();break
    case 'variant':{
      const scroll=$('.description').scrollTop,bookScroll=modal.scrollTop
      detail(...value.split('/'))
      $('.description').scrollTop=scroll;modal.scrollTop=bookScroll
      $('.variants [aria-pressed=true]')?.focus({preventScroll:true})
      break
    }
    case 'prev':atlasEntry(atlasIndex-1);break
    case 'next':atlasEntry(atlasIndex+1);break
    case 'readFind':openFind(chosen);break
    case 'specimen':openFind(world.finds[+value]);break
    case 'contents':toggleContents();break
    case 'stats':
    case 'clue':{
      const section=$('#'+action)
      section.hidden=!section.hidden
      sheet.querySelector('[data-do="'+action+'"]').setAttribute('aria-expanded',String(!section.hidden))
      break
    }
    case 'return':
      close();scoreUntil=0;guide=sign
      if(distance(sign,player)<finishRadius)tell('Jsi u rozcestníku U Tří smrků.')
      else walkTo(sign)
      break
    case 'guess':guess(value);break
    case 'pick':pick();break
    case 'month':chooseMonth();break
    case 'new':begin(null,+value);break
    case 'mapguide':close();if(guide===sign)guide=null;guideToFind();break
  }
}
