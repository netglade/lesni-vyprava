async function compare(before,first,after,species){
  const $=s=>document.querySelector(s),figures=[...document.querySelectorAll('figure')]
  const baseline=$('#baseline')
  const revisions=[before,first,after]
  const revisionLabels=['Původní','První návrh','Nyní']
  baseline.onchange=request
  const refs={"bedla":"https://www.myko.cz/files/aktuality/001469/_10c_PM_beVys_Kras_P1570332A.jpg","egg":"https://www.goat.cz/Houby/Skupiny/Bedly/BedlaVysoka/_BigSize/002.jpg","klouzek":"https://www.funghiitaliani.it/uploads/monthly_11_2011/post-12947-0-16037100-1320573256.jpg","bun":"https://www.myko.cz/myko/public/images/myko/0066/2012/0066-2012-0000-1328.jpg","babka":"https://www.mykologie.net/images/houby/Xerocomellus%20chrysenteron.jpg","cervena":"https://www.myko.cz/files/aktuality/002066/_26_sou_Mucer_KosnCL.jpg","smrk":"https://www.muzeumcb.cz/files/images/Spolky/Mykologicky-klub/Houby/hribovite/Boletus-edulis-2018-07-05-JS.jpg"}
  const focus={bedla:'Bedla',klouzek:'Klouzek',babka:'Babka',cervena:'Muchomůrka',smrk:'Hřib smrkový'}
  const labels={normal:'Dospělá',young:'Mladá',slug:'Požerek',mold:'Nedohub'}
  const names=Object.fromEntries(species.map(x=>[x.id,x]))
  const pair=$('.pair'),choice=$('#choose')
  let id='bedla',stage='normal',pitch=.27,yaw=-.32,zoom=1,drag,queued=false
  const story=()=>{
    if(id==='bedla')return stage==='young'?'Podlouhlý klobouk se dole uzavírá kolem třeně. Závoj ještě kryje lupeny.':'Pod prstenem jsou teď jemnější, méně kontrastní šupinky. Směrem k rozšířené bázi kresba postupně mizí. Klobouk zůstal jako v prvním návrhu.'
    if(id==='klouzek')return stage==='young'?'Podívej se pod klobouk. Světlý závoj spojuje okraj klenutého klobouku s krátkým silným třeněm a zakrývá póry.':'Zespodu je vidět světle béžová blána. U třeně má jemné hnědé skvrnky. Tvar prstenu a lesk klobouku zůstaly stejné.'
    if(id==='babka')return stage==='young'?'Mladá babka má ještě celistvou sametovou pokožku.':'Shora je nejlépe vidět suchá šedohnědá pokožka. Pukliny mají různou šířku, jen místy prosvítá tlumená červená.'
    if(id==='cervena')return 'Odlesk mezi bílými stroupky je zhruba v polovině mezi původní a matnou verzí. Vlevo můžeš přepínat obě starší verze.'
    if(id==='smrk')return 'Klobouk zůstal spíš matný. Při otáčení je na něm opět vidět měkký odlesk. Vlevo můžeš přepínat obě starší verze.'
    return 'Na obou stranách vidíš stejnou plodnici. Při otáčení je na matnějším klobouku lépe vidět kresba povrchu. Osvětlení v lese se nemění.'
  }
  for(const s of species)choice.add(new Option(s.name,s.id))
  for(const [key,name] of Object.entries(focus)){
    const b=document.createElement('button');b.textContent=name;b.dataset.id=key
    b.onclick=()=>select(key);$('#species').insertBefore(b,choice)
  }
  choice.onchange=()=>select(choice.value)
  function select(key,age='normal',look){
    if(id!==key)baseline.value=examples.some(([species])=>species===key)?'first':'before'
    id=key;stage=age;choice.value=id
    const s=names[id]
    $('h1').textContent=s.name+(id==='babka'?' · babka':'')
    $('#latin').textContent=s.latin
    $('#notes').textContent=story()
    $('#myko').href=s.url
    const photo=stage==='young'&&id==='bedla'?refs.egg:stage==='young'&&id==='klouzek'?refs.bun:refs[id]
    $('#photo').hidden=!photo;$('#photo').href=photo||s.url
    for(const b of document.querySelectorAll('#species button'))b.setAttribute('aria-pressed',b.dataset.id===id)
    const ages=$('#age');ages.replaceChildren()
    for(const [k,name] of Object.entries(labels)){
      if(k==='mold'&&!['babka','hnedy'].includes(id))continue
      const b=document.createElement('button')
      b.textContent=name;b.setAttribute('aria-pressed',k===stage);b.onclick=()=>select(id,k,pitch)
      ages.append(b)
    }
    reset(look)
  }
  function reset(angle){
    pitch=angle??(examples.find(([key])=>key===id)?.[2]??(id==='babka'?.66:.19));yaw=-.32;zoom=1;request()
  }
  function request(){
    if(!queued){queued=true;requestAnimationFrame(render)}
  }
  function render(){
    queued=false
    if($('#viewer').hidden)return
    const ratio=Math.min(2,Math.max(1.35,devicePixelRatio))
    figures.forEach((f,i)=>{
      const w=Math.round(f.clientWidth*ratio),h=Math.round(f.clientHeight*ratio)
      const draw=i===1?after:baseline.value==='first'?first:before
      const c=draw(id,stage==='normal'?0:391,pitch,yaw,zoom,w,h,false,stage,false,true)
      if(c.parentNode!==f){f.querySelector('canvas')?.remove();f.append(c)}
    })
    $('output').textContent=Math.round(100*zoom)+' %'
    const active=pitch>.6?1:pitch<-.3?2:0
    Array.from($('#angles').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===active))
  }
  function rotate(x,y){yaw+=x;pitch=Math.max(-1.5,Math.min(1.5,pitch+y));request()}
  pair.onpointerdown=e=>{if(e.target.closest("select"))return;pair.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
  pair.onpointermove=e=>{if(drag){rotate((drag[0]-e.clientX)*.013,(e.clientY-drag[1])*.011);drag=[e.clientX,e.clientY]}}
  pair.onpointerup=pair.onpointercancel=pair.onlostpointercapture=()=>drag=null
  pair.onkeydown=e=>{
    if(e.target!==pair)return
    const d={ArrowLeft:[-.22,0],ArrowRight:[.22,0],ArrowDown:[0,-.17],ArrowUp:[0,.17]}[e.key]
    if(d){e.preventDefault();rotate(...d)}
  }
  function scale(d){zoom=Math.min(1.9,Math.max(.7,zoom+d));request()}
  pair.onwheel=e=>{if(e.target.closest("select"))return;e.preventDefault();scale(-.001*e.deltaY)}
  $('#zoom button').onclick=()=>scale(-.13);$('#zoom output+button').onclick=()=>scale(.13)
  $('#reset').onclick=()=>reset()
  Array.from($('#angles').children).forEach((b,i)=>b.onclick=()=>{pitch=[.075,1.14,-.94][i];request()})
  const examples=[
    ['bedla','normal',.12,'Bedla vysoká','Jemnější kresba na třeni, která směrem dolů slábne.'],
    ['klouzek','normal',-.35,'Klouzek obecný','Světle béžová spodní strana prstenu.'],
    ['cervena','normal',.33,'Muchomůrka červená','Lesk na půli cesty mezi oběma verzemi.'],
    ['smrk','normal',.33,'Hřib smrkový','Dvě třetiny cesty k matnějšímu klobouku.']
  ]
  function detail(key,stage,a){
    $('#summary').hidden=true;$('#viewer').hidden=false
    if(key){baseline.value='first';select(key,stage,a)}else request()
    window.scrollTo(0,0)
  }
  function overview(){
    $('#summary').hidden=false;$('#viewer').hidden=true
    const board=$('#board')
    if(!board.children.length)for(const [key,age,a,name,note] of examples){
      const entry=document.createElement('article')
      entry.innerHTML='<div class="description"><h2>'+name+'</h2><p>'+note+'</p></div>'
      entry.dataset.link=key;entry.tabIndex=0;entry.role='button'
      entry.onclick=()=>detail(key,age,a);entry.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();entry.click()}}
      revisions.forEach((draw,i)=>{
        const c=draw(key,0,a,-.32,1,880,800,false,age,false,true)
        const sample=document.createElement('div');sample.className='sample'
        const label=document.createElement('span');label.className='boardLabel'
        label.textContent=revisionLabels[i]
        const image=new Image();image.src=c.toDataURL();image.alt=name+' · '+label.textContent
        sample.append(label,image);entry.append(sample)
      })
      board.append(entry)
    }
    window.scrollTo(0,0)
  }
  $('#back').onclick=()=>detail();$('#overview').onclick=overview
  $('#loading').hidden=true;$('#viewer').hidden=false;select(id)
  window.addEventListener('resize',request)
  if(location.hash==='#prehled')overview()
}
