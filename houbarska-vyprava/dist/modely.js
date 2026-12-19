import {icon} from './icons.js'
import {catalog,categories} from './model-catalog.js'
import {library,buildModel,releaseModel} from './model-factory.js'
import {modelOrigin} from './model-origin.js'
import {studio} from './model-renderer.js'

const $=id=>document.getElementById(id)
const paths={
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  box:'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5M12 12v10',
  wire:'M3 6l12-3 6 6-3 12-12-3z M3 6l15 15M6 18l9-15 3 18M3 6l18 3-15 9',
  move:'M2 12h20M12 2v20M5 9l-3 3 3 3m14-6 3 3-3 3M9 5l3-3 3 3m-6 14 3 3 3-3',
  orbit:'M4 9C-2 14 6 18 15 16l-3-3m3 3-3 4M20 15c6-5-2-9-11-7l3 3M9 8l3-4',
  download:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
  shuffle:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16',
  fungi:'M4 13c-4 0 0-10 8-10s12 10 8 10ZM10 13l-2 6q0 3 4 3t4-3l-2-6',
  animals:'M7 15c3-6 7-6 10 0 6 7-1 7-3 6a5 5 0 0 0-4 0c-2 1-9 1-3-6ZM3 8a2 2.7 0 1 0 .1 0M9 3a1.8 2.6 0 1 0 .1 0m5.9 0a1.8 2.6 0 1 0 .1 0M21 8a2 2.7 0 1 0 .1 0',
  brackets:'M3 2v20M3 8Q16 0 20 9q0 4-17 2M3 15q10-4 13 1t-13 3M7 7q5-1 8 1',
  wood:'M7 20c-6 0-6-12 0-12s6 12 0 12ZM6 8l10-4c6-1 8 10 3 12L8 20M7 12q-2 2 0 4m6-7 6-2m-5 6 4-1',
  floor:'M12 3 2 8l10 5 10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  drop:'M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12ZM9 15q0 2 2 2'
}
const symbol=k=>paths[k]?'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>':icon(k)
const groupIcon=g=>symbol(({all:'grid',trees:'tree',plants:'leaf',gear:'basket'})[g]||g)
document.querySelectorAll('[data-i]').forEach(n=>n.outerHTML=symbol(n.dataset.i))
const num=n=>n.toLocaleString('cs-CZ',{maximumFractionDigits:1})
const flat=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
const canvas=$('model'),stage=$('stage'),main=document.querySelector('main'),sidebar=document.querySelector('aside'),article=document.querySelector('article')
const mobile=matchMedia('(max-width:970px)')
const states=new Map(),initial=new URLSearchParams(location.hash.slice(1))
let entry=catalog.find(e=>e.id===initial.get('model'))||catalog[0],variant=0,seed=entry.seed,category='all',gallery=false
let lib,draw,model,view={},pixel=0,dirty=false,spin=false,pan=false,wire=false,visible=catalog
const pressed=(id,b)=>$(id).setAttribute('aria-pressed',String(b))
function issue(err){
  console.error(err);$('notice').hidden=false
  $('notice').textContent='Náhled se nepodařilo načíst. '+err.message
}
function focusLabel(){
  const b=$('focusPart')
  const labels=entry.group==='trees'?['Kořeny','Koruna','Celý strom']:entry.id==='glove'?['Rukavice','Celá ruka']:
    ['fungi','brackets'].includes(entry.group)?['Zespodu','Shora','Celý model']:[]
  b.hidden=!labels.length
  if(labels.length)b.innerHTML=symbol('look')+labels[view.part||0]
}
function focusPart(){
  const part=(view.part||0)+1
  reset()
  const {root,focus,span}=model
  if(entry.group==='trees'&&part<=2){
    view.angle=part===1?.26:.02
    view.pivot=root.userData.base.clone()
    view.pivot.y+=part===1?span*.033:(focus.y-view.pivot.y)*1.47
    zoom(part===1?Math.min(11,span*1.35):1.88)
  }else if(entry.id==='glove'&&part===1){
    view.pivot=root.userData.hand
    zoom(3.2)
  }else if(['fungi','brackets'].includes(entry.group)&&part<=2){
    view.angle=part===1?-1.07:1.39
  }else return
  view.part=part;focusLabel()
}
function reset(){
  view={yaw:model.yaw,angle:model.angle,x:0,y:0,zoom:1}
  setSpin(false);dirty=true;focusLabel()
}
function setSpin(b){spin=b;pressed('spin',b)}
function zoom(z){view.zoom=clamp(z,.38,24);dirty=true}
function rotate(a,b){setSpin(false);view.yaw+=a;view.angle=clamp(view.angle+b,-1.568,1.568);dirty=true}
function show(){
  if(!model||!canvas.clientWidth)return
  pixel=draw(model,canvas,{...view,wire},Math.min(devicePixelRatio,2)).pixel
  $('zoom').textContent=Math.round(100*view.zoom)+' %'
  const s=$('shadow')
  s.hidden=view.zoom>1.3||Math.abs(view.angle)>.48||['floor','brackets','animals'].includes(entry.group)||entry.id==='knife'||entry.id==='glove'
  const width=Math.min(model.size.x,model.span)*.75/pixel
  s.style.width=width+'px';s.style.left='calc(50% - '+(width/2+view.x/pixel)+'px)'
  s.style.top=(canvas.offsetTop+canvas.clientHeight/2+(model.size.y*.48+view.y)/pixel-stage.clientHeight*.025)+'px'
  dirty=false
}
function rebuild(keep=false){
  const next=buildModel(lib,entry,variant,seed)
  const prev=model
  if(prev)releaseModel(prev)
  model=next
  if(!keep||!prev)reset()
  else{
    if(view.pivot){
      const offset=view.pivot.clone().sub(prev.focus).multiplyScalar(model.span/prev.span)
      view.pivot=model.focus.clone().add(offset)
      if(entry.id==='glove')view.pivot=model.root.userData.hand
      if(entry.group==='trees'&&view.part===1){
        view.pivot=model.root.userData.base.clone()
        view.pivot.y+=model.span*.033
      }
    }
    view.x*=model.span/prev.span;view.y*=model.span/prev.span
  }
  $('notice').hidden=true
  states.set(entry.id,{seed,variant})
  const hash=new URLSearchParams({model:entry.id,v:variant})
  if(seed!==null)hash.set('k',seed)
  history.replaceState(null,'','#'+hash)
  const unit=model.span>=2?1:100
  $('size').textContent=model.size.toArray().map(x=>num(x*unit)).join(' × ')+(unit===1?' m':' cm')
  $('sizeLabel').textContent='Rozsah Š × V × H'
  $('triangles').textContent=num(model.triangles)
  const scan=model.root.userData.scan
  $('scanValues').hidden=!scan
  if(scan){
    const {light,warm,gain}=scan
    const shift=num(Math.abs(warm)*100)+' %'
    $('scanValues').textContent='Jas '+num(light*100)+' %'+(gain===1?'':' · výška '+num(gain*100)+' %')+
      '\nČervená '+(warm>=0?'+':'−')+shift+' · modrá '+(warm>=0?'−':'+')+shift
  }
  show()
}
let last=0
function frame(now){
  if(!gallery&&visible.length&&model){
    if(spin&&now-last>31){view.yaw+=Math.min(.07,(now-last)/1000)*.62;dirty=true;last=now}
    if(dirty)show()
  }
  requestAnimationFrame(frame)
}
new ResizeObserver(()=>dirty=true).observe(canvas)

// One WebGL context serves the main view and the visible thumbnails. The
// gallery keeps only small compressed images, never a scene per catalogue row.
const cache=new Map(),pending=new Set()
let scheduled=false
function schedule(){
  if(!scheduled&&pending.size){scheduled=true;requestAnimationFrame(oneThumb)}
}
function oneThumb(){
  scheduled=false
  const img=pending.values().next().value
  if(!img)return
  pending.delete(img)
  if(img.isConnected&&img.clientWidth){
    const {index,v,key}=img.dataset,e=catalog[index]
    let m
    try{
      if(!cache.has(key)){
        m=buildModel(lib,e,Number(v),e.seed===null?null:Number(img.dataset.seed))
        const thumb=$('thumb')
        draw(m,thumb)
        if(cache.size>=320)cache.delete(cache.keys().next().value)
        cache.set(key,thumb.toDataURL('image/webp',.94))
      }
      img.src=cache.get(key);observer.unobserve(img)
    }catch(err){console.error(e.id,err)}
    finally{if(m)releaseModel(m)}
  }
  schedule()
}
const observer=new IntersectionObserver(items=>{
  for(const item of items)if(item.isIntersecting)pending.add(item.target);else pending.delete(item.target)
  schedule()
})
function preview(parent,e,v=0,s=e.seed){
  const img=document.createElement('img'),key=[e.id,v,s].join('/')
  img.alt='';Object.assign(img.dataset,{index:catalog.indexOf(e),v,seed:s,key})
  if(cache.has(key))img.src=cache.get(key)
  else observer.observe(img)
  parent.querySelector('.preview').append(img)
}
function clearRows(parent){
  for(const img of parent.querySelectorAll('.preview img')){pending.delete(img);observer.unobserve(img)}
  parent.replaceChildren()
}
function selectVariant(i){
  if(i<0||i>=entry.variants.length)return
  variant=i
  const {type,origin,changes,source,asset}=modelOrigin(entry,i)
  $('modelType').innerHTML=symbol(entry.scan?'box':'wire')+type
  $('provenance').textContent=origin
  $('credit').hidden=!asset
  if(asset){
    const link=$('credit').querySelector('a')
    link.href=asset.url
    link.textContent=asset.label+' ↗'
    $('credit').querySelector('small').textContent=asset.authors+' · CC0'
  }
  $('source').textContent=source
  $('seedNote').textContent=changes
  const maps=entry.id==='post'&&i?['firskin','firskin-n']:entry.maps
  if($('maps').dataset.key!==entry.id+'/'+maps.join(','))showMaps(entry,maps)
  const buttons=$('variants').children
  for(let j=0;j<buttons.length;j++)buttons[j].setAttribute('aria-pressed',j===i)
  const b=buttons[i]
  $('variants').scrollLeft=b.offsetLeft-(b.parentElement.clientWidth-b.offsetWidth)/2
  $('back').disabled=i===0;$('next').disabled=i===buttons.length-1
}
function changeVariant(i){
  if(i<0||i>=entry.variants.length)return
  selectVariant(i);rebuild(entry.id!=='post')
}
function variants(){
  const strip=$('variants')
  clearRows(strip)
  $('nVariants').textContent=entry.variants.length
  for(const [i,label] of entry.variants.entries()){
    const b=document.createElement('button')
    b.innerHTML='<div class="preview"></div><span>'+label+'</span>';b.onclick=()=>changeVariant(i)
    strip.append(b);preview(b,entry,i,seed)
  }
  selectVariant(variant)
}
function fact(i,label,text){
  return '<div class="fact">'+symbol(i)+'<div><b>'+label+'</b><p>'+text+'</p></div></div>'
}
function info(){
  const e=entry
  $('info').innerHTML='<div class="kicker">'+groupIcon(e.group)+categories[e.group]+'<span>'+String(catalog.indexOf(e)+1).padStart(2,'0')+' / '+catalog.length+'</span></div><h2>'+e.name+'</h2>'+
    (e.latin?'<p class="latin">'+e.latin+'</p>':'')+(e.desc?'<p class="description">'+e.desc+'</p>':'')
  $('facts').innerHTML='<h3>Výskyt ve hře</h3>'+fact('pin',e.group==='gear'?'Použití':'Stanoviště',e.where)+
    (e.season?fact('calendar','Sezóna',e.season):'')+
    (e.hosts&&e.id!=='bedla'?fact('tree',e.id==='liskovka'?'Opad pod stromy':'Hostitelské stromy',e.hosts):'')+
    fact(e.group==='gear'?'info':e.group==='animals'?'steps':'settings','Podmínky',e.rule)
  $('generator').hidden=seed===null
  $('seed').value=seed??''
}
function showMaps(e,maps){
  $('maps').dataset.key=e.id+'/'+maps.join(',')
  $('maps').hidden=!maps.length&&!e.url
  $('maps').innerHTML='<h3>Textury a masky</h3><div></div>'
  if(e.url){
    $('maps').innerHTML='<h3>Podklady</h3><a target="_blank" rel="noopener noreferrer" href="'+e.url+'">Atlas České mykologické společnosti ↗</a><p class="mapName">Popis výskytu platí pro hru. Podle modelů neurčuj skutečné houby.</p>'
  }
  for(const name of maps){
    const img=new Image(),b=document.createElement('button'),url=lib.maps[name].image.src
    b.title=img.alt=name;img.src=url;b.append(img)
    b.onclick=()=>{
      const dialog=$('texture')
      dialog.querySelector('strong').textContent=name+' · '+img.naturalWidth+' × '+img.naturalHeight
      dialog.querySelector('img').src=url;dialog.showModal()
    }
    $('maps').lastElementChild.append(b)
  }
}
function select(e){
  entry=e
  const saved=states.get(e.id)
  variant=saved?.variant??0;seed=saved?.seed??e.seed
  if(gallery)layout(false)
  info();variants();rebuild();article.scrollTop=0;main.scrollTop=0
  for(const b of $('list').children){
    const active=b.dataset.id===entry.id
    b.setAttribute('aria-current',active)
    if(active){
      const r=b.getBoundingClientRect(),s=sidebar.getBoundingClientRect()
      if(r.top<s.top+55||r.bottom>s.bottom)sidebar.scrollTop+=r.top-s.top-60
    }
  }
  document.title=entry.name+' · Atlas modelů · Lesní výprava'
}
function layout(grid){
  gallery=grid
  const empty=!visible.length
  $('empty').hidden=!empty
  $('gallery').hidden=!grid||empty
  for(const el of [sidebar,$('workspace'),article])el.hidden=grid||empty
  pressed('detailBtn',!grid);pressed('gridBtn',grid)
  main.scrollTop=0;dirty=true
  if(grid)cards($('gallery'))
}
function cards(parent){
  clearRows(parent)
  for(const e of visible){
    const b=document.createElement('button')
    b.className='card';b.dataset.id=e.id
    b.setAttribute('aria-current',e===entry)
    b.innerHTML='<div class="preview"></div><span>'+e.name+'<small>'+(parent===$('list')&&e.latin?e.latin:categories[e.group]+' · '+e.variants.length+' '+(e.variants.length===1?'varianta':e.variants.length<5?'varianty':'variant'))+'</small></span>'+symbol('next')
    if(parent===$('gallery')){
      const type=document.createElement('small')
      type.className='type'
      type.textContent=modelOrigin(e).type
      b.querySelector('span').append(type)
    }
    b.onclick=()=>select(e);parent.append(b);preview(b,e)
  }
}
function filter(){
  const terms=flat($('search').value.trim()).split(/\s+/)
  visible=catalog.filter(e=>{
    if(category!=='all'&&category!==e.group)return false
    return terms.every(t=>searchIndex.get(e).includes(t))
  })
  $('listTitle').textContent=category==='all'?'Všechny modely':categories[category]
  $('total').textContent=visible.length
  for(const b of $('categories').children)b.setAttribute('aria-pressed',b.dataset.group===category)
  cards($('list'));sidebar.scrollTop=0
  layout(gallery||mobile.matches)
  if(visible.length&&!gallery)select(visible.includes(entry)?entry:visible[0])
}
function regenerate(k){
  if(seed===null||!Number.isInteger(k)||k<0||k>4294967295){$('seed').value=seed;return}
  seed=k;$('seed').value=k
  rebuild(true);variants()
}
function expand(){
  const full=document.body.classList.toggle('full')
  $('expand').innerHTML=icon(full?'exit':'full')
  $('expand').title=full?'Zavřít velký náhled (Esc)':'Zvětšit náhled (F)'
  $('expand').setAttribute('aria-label',$('expand').title)
}
function controls(){
  $('search').oninput=filter
  $('clear').onclick=()=>{$('search').value='';category='all';filter()}
  $('gridBtn').onclick=()=>layout(true)
  $('detailBtn').onclick=()=>{if(visible.length)select(visible.includes(entry)?entry:visible[0])}
  $('regen').onclick=()=>regenerate(1+Math.floor(Math.random()*2147483646))
  $('seed').onchange=e=>regenerate(/^\d+$/.test(e.target.value)?Number(e.target.value):NaN)
  $('seed').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
  $('back').onclick=()=>changeVariant(variant-1)
  $('next').onclick=()=>changeVariant(variant+1)
  $('expand').onclick=expand
  $('focusPart').onclick=focusPart
  $('reset').onclick=canvas.ondblclick=reset
  $('spin').onclick=()=>setSpin(!spin)
  $('wire').onclick=()=>{wire=!wire;pressed('wire',wire);dirty=true}
  $('pan').onclick=()=>{pan=!pan;pressed('pan',pan);canvas.classList.toggle('drag',pan)}
  $('save').onclick=()=>{
    show()
    const a=document.createElement('a')
    a.href=canvas.toDataURL();a.download=[entry.id,variant+1,seed].filter(k=>k!==null).join('-')+'.png';a.click()
  }
  $('plus').onclick=()=>zoom(view.zoom*1.25)
  $('minus').onclick=()=>zoom(view.zoom/1.25)
  $('zoom').onclick=()=>zoom(1)
  for(const b of document.querySelectorAll('.swatches button'))b.onclick=()=>{
    stage.dataset.bg=b.dataset.bg
    for(const n of b.parentElement.children)n.setAttribute('aria-pressed',n===b)
  }
  const pointers=new Map()
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);setSpin(false)
  }
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId)
    if(!prev)return
    const dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY
    pointers.set(e.pointerId,e)
    if(pointers.size===2){
      const other=[...pointers.values()].find(p=>p!==e)
      const dist=p=>Math.max(1,Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY))
      zoom(view.zoom*dist(e)/dist(prev))
      view.x-=dx*pixel*.5;view.y+=dy*pixel*.5
    }else if(pan||e.shiftKey||e.buttons===2){
      view.x-=dx*pixel;view.y+=dy*pixel;dirty=true
    }else rotate(-dx*.011,dy*.009)
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
  canvas.onwheel=e=>{e.preventDefault();zoom(view.zoom*Math.exp(-e.deltaY*.0016))}
  document.addEventListener('keydown',e=>{
    if($('texture').open||e.metaKey||e.ctrlKey||e.altKey)return
    if(e.target.tagName==='INPUT'){if(e.key==='Escape')e.target.blur();return}
    const k=e.key.toLowerCase()
    if(k==='/'&&!document.body.classList.contains('full')){e.preventDefault();$('search').focus();return}
    if(gallery||!visible.length)return
    const keys={arrowleft:()=>rotate(.17,0),arrowright:()=>rotate(-.17,0),arrowup:()=>rotate(0,.14),arrowdown:()=>rotate(0,-.14),
      home:reset,'+':$('plus').onclick,'-':$('minus').onclick,f:expand,r:$('regen').onclick,escape:()=>{if(document.body.classList.contains('full'))expand()}}
    if(Object.hasOwn(keys,k)){e.preventDefault();keys[k]()}
  })
}
const searchIndex=new Map()
async function start(){
  lib=await library()
  for(const e of catalog){
    const fields=[e.name,e.latin,categories[e.group],e.id,...e.variants]
    for(const i of e.variants.keys()){
      const {type,origin,asset,source}=modelOrigin(e,i)
      fields.push(type,origin,source,asset?.label,asset?.authors)
    }
    searchIndex.set(e,flat(fields.join(' ')))
  }
  draw=studio(lib)
  const thumb=document.createElement('canvas');thumb.id='thumb';document.body.append(thumb)
  for(const [id,name] of Object.entries(categories)){
    const b=document.createElement('button')
    b.dataset.group=id;b.setAttribute('aria-pressed',id===category)
    b.innerHTML=groupIcon(id)+name+'<small>'+catalog.filter(e=>id==='all'||e.group===id).length+'</small>'
    b.onclick=()=>{category=id;$('search').value='';filter();b.scrollIntoView({block:'nearest',inline:'nearest'})}
    $('categories').append(b)
  }
  const v=Number(initial.get('v')),k=Number(initial.get('k'))
  states.set(entry.id,{variant:Number.isInteger(v)&&v>=0&&v<entry.variants.length?v:0,seed:entry.seed!==null&&initial.has('k')&&Number.isInteger(k)&&k>=0&&k<=4294967295?k:entry.seed})
  controls()
  $('total').textContent=catalog.length
  cards($('list'));select(entry);requestAnimationFrame(frame)
}
start().catch(issue)
