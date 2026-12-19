import fs from 'node:fs'
import {join} from 'node:path'
const dir=process.argv[2]
const pics=Array.from({length:35},(_,i)=>'data:image/jpeg;base64,'+fs.readFileSync(join(dir,'navrh-'+i+'.jpg'),'base64'))
const css=fs.readFileSync('dist/game.css','utf8').split('\n').slice(0,4).join('\n').replace(/url\((vendor\/[^)]+)\)/g,(_,p)=>'url(data:font/woff2;base64,'+fs.readFileSync('dist/'+p,'base64')+')')
const credits=['fraunces','nunito-sans'].map(s=>fs.readFileSync('dist/vendor/LICENSE-'+s+'.txt','utf8')).join('\n')
const emblem=fs.readFileSync('dist/emblem.svg','utf8')
const doc=`<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Jehličí pod stromy · Lesní výprava</title><style>${css}
*{box-sizing:border-box}body{margin:0;background:#0d1b16;color:#fff4df;font:550 16px/1.35 Nunito,sans-serif}
main{width:min(1280px,96%,max(900px,144vh));margin:auto;padding:16px 0 24px}
header,.r,nav,footer,.tab,.legend,.top{display:flex;align-items:center;gap:12px}
header,footer,.legend{justify-content:space-between}header{margin-bottom:14px}header svg{width:93px}
h1,h2{font:500 32px/1.14 Fraunces,Georgia,serif;letter-spacing:-.03em;margin:0}small,.tag{font-size:11px;letter-spacing:.18em;text-transform:uppercase;font-weight:840;color:#edc980}
button{color:inherit;background:#162a22;outline-offset:3px;cursor:pointer;font:760 14px Nunito,sans-serif;border:1px solid #ffffff28;border-radius:22px;padding:8px 14px;white-space:nowrap}button:hover{background:#30483b}button[aria-pressed=true]{background:#ffd891;border-color:#ffd891;color:#16251b}
button:focus-visible,input:focus-visible{outline:2px solid #fff5c7}
nav{gap:6px;overflow-x:auto;scrollbar-width:thin;padding:2px 0 12px}nav button{background:transparent;flex:auto;padding:8px 10px}
#quad{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
#quad button,figure{position:relative;display:block;overflow:hidden;padding:0;border:0;border-radius:11px;background:#1a2c23;aspect-ratio:16/9;margin:0;width:100%}
img{display:block;width:100%;height:100%;object-fit:contain;user-select:none;pointer-events:none}
#quad button:hover img{filter:brightness(1.055)}
.tab,.tag{position:absolute;top:11px;left:11px;background:#0d1b16ec;padding:5px 13px 5px 5px;color:#fff8e4;border-radius:24px;gap:9px;font-size:15px;box-shadow:0 2px 20px #0003}
.tab strong{border-radius:50%;display:grid;place-items:center;background:#ffda99;color:#14251c;width:28px;height:28px;font-size:15px;font-weight:920}
.tag{font-size:12px;padding:8px 14px;letter-spacing:.05em;text-transform:none}#b{left:auto;right:11px}
legend,p{margin:0}footer{margin-top:13px;font-size:14px;color:#c0cebd}footer span{font-size:12px;letter-spacing:.06em}
[hidden]{display:none!important}.r{gap:6px}figure{--split:0%;touch-action:pan-y}#left{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--split)) 0 0)}
.line{width:2px;box-shadow:0 2px 5px #0006;position:absolute;top:0;bottom:0;left:var(--split);background:#fff5da;pointer-events:none}
.line i{display:grid;place-items:center;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:#ffda99;color:#0c1a14;border-radius:50%;width:41px;height:41px;font:700 23px Nunito}
input{position:absolute;left:0;top:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}
.legend{margin-top:13px;color:#cbd6c7}.legend h2{color:#fff4df;font-size:24px}.legend p{font-size:15px;margin-top:3px}.legend button{min-width:39px}
@media(max-width:850px){main{width:95%}header{flex-wrap:wrap;gap:11px}header svg{width:66px}h1{font-size:26px}header .r:last-child{gap:4px}button{padding:7px 10px}.tab{font-size:13px;top:7px;left:7px;padding:3px 11px 3px 3px}.tab strong{width:23px;height:23px;font-size:13px}footer span{display:none}.legend{align-items:flex-start;flex-direction:column}footer{font-size:13px}}
@media(max-width:600px){#quad{grid-template-columns:1fr}#quad button{border-radius:7px}small{font-size:10px}header{margin-bottom:8px}.legend p{font-size:14px}header .r:first-child{width:100%}header .r:last-child{width:100%}header button{flex:auto}#quad{gap:8px}}
</style></head>
<body><main>
<header><div class="top">${emblem}<div><small>Lesní výprava &nbsp; / &nbsp; Čtyři návrhy</small><h1>Jehličí pod stromy</h1></div></div>
<div class="r"><button id="grid">Všechny návrhy</button><button id="orig">Výchozí stav</button><button id="compare">Porovnat</button></div></header>
<nav aria-label="Stanoviště a výška pohledu"></nav>
<div id="quad" aria-label="Čtyři návrhy půdy"></div>
<div id="single" hidden><figure><img id="right" alt=""><img id="left" alt=""><div class="line"><i>↔</i></div><b class="tag" id="a">Výchozí stav</b><b class="tag" id="b"></b><input type="range" min="0" max="100" step=".1" value="44" aria-label="Podíl výchozího povrchu"></figure>
<div class="legend"><div aria-live="polite"><h2></h2><p></p></div><div class="r" id="pick" aria-label="Návrh"></div></div></div>
<footer><div id="hint"></div><span>STEJNÝ LES &nbsp; · &nbsp; ZÁŘÍ &nbsp; · &nbsp; FOTOREŽIM</span></footer>
</main><script>
const files=${JSON.stringify(pics)}
const $=q=>document.querySelector(q),button=(label,action)=>{const e=document.createElement('button');e.textContent=label;e.onclick=action;return e}
const sites=['Smrčina ve stoje','U babek','Pod pařezem','Pod větvemi','V boru','Borové jehlice','Detail u klobouku']
const names=['Výchozí stav','Suchý koberec','Slehlá hrabanka','Šišky a větvičky','Mechové polštáře']
const copy=['Podklad před čtyřmi návrhy.','Souvislá vrstva překřížených jehlic. Místy na ní leží světlejší, čerstvě opadané jehličí.','Jemnější tmavé jehličí se v prohlubních mísí s rozloženým listím a drobnými zbytky dřeva.','Mezi jehlicemi leží prostorové šišky, úlomky kůry a rozvětvené konce větviček.','Na vlhčích místech vystupují ostrůvky mechu. Mezi nimi se zachytávají jednotlivé jehlice.']
const letter=i=>' ABCD'[i],title=i=>i?letter(i)+' · '+names[i]:names[0]
let site=1,selected=3,mode='grid',split=44
const choose=k=>{site=k;render()},screen=s=>{mode=s;render()}
const pick=i=>{selected=i;screen(mode==='compare'?'compare':'single')}
const mark=(el,value)=>el.setAttribute('aria-pressed',String(value))
for(const i of [1,0,6,2,3,4,5]){const e=button(sites[i],()=>choose(i));e.dataset.site=i;$('nav').append(e)}
for(let i=1;i<=4;i++){
 const e=button('',()=>pick(i));e.innerHTML='<img alt=""><span class="tab"><strong>'+letter(i)+'</strong>'+names[i]+'</span>'
 e.setAttribute('aria-label','Zvětšit '+title(i));$('#quad').append(e)
 const option=button(letter(i),()=>pick(i));option.setAttribute('aria-label',title(i));$('#pick').append(option)
}
function divide(){ $('figure').style.setProperty('--split',split+'%');$('.line').hidden=mode!=='compare'||split<.5||split>99.5;$('#a').hidden=mode!=='compare'||split<13;$('#b').hidden=mode==='compare'&&split>78 }
function render(){
 const grid=mode==='grid',compare=mode==='compare',i=mode==='orig'?0:selected
 for(const el of $('nav').children)mark(el,+el.dataset.site===site)
 for(const id of ['grid','compare','orig'])mark($('#'+id),mode===id)
 $('#quad').hidden=!grid;$('#single').hidden=grid
 const base=site*5
 if(grid)Array.from($('#quad').children).forEach((el,j)=>{el.firstChild.src=files[base+j+1];el.firstChild.alt=sites[site]+' · '+names[j+1]})
 else{
   $('#right').src=files[base+i];$('#right').alt=title(i)+' · '+sites[site]
   $('#left').src=files[base];$('#left').hidden=!compare;$('#left').alt='Výchozí stav · '+sites[site]
   $('input').hidden=!compare;$('#b').textContent=title(i)
   $('h2').textContent=title(i);$('.legend p').textContent=copy[i];divide()
   Array.from($('#pick').children).forEach((e,j)=>mark(e,i===j+1))
 }
 $('#hint').textContent=grid?'Kliknutím zvětšíš návrh. Klávesami A až D přepneš mezi povrchy.':compare?'Táhni dělicí čáru. Vlevo je výchozí půda, vpravo vybraný návrh.':'Záběr změníš nahoře. Klávesou Esc se vrátíš ke všem návrhům.'
}
$('#grid').onclick=()=>screen('grid');$('#orig').onclick=()=>screen('orig')
$('#compare').onclick=()=>screen(mode==='compare'?'single':'compare')
$('input').oninput=e=>{split=+e.target.value;divide()}
document.addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;const idx='abcd'.indexOf(e.key.toLowerCase());if(idx>=0)pick(idx+1);if(e.key==='Escape')screen('grid')})
render()
</script><!--${credits.replaceAll('-->','-- >')}--></body></html>`
fs.writeFileSync(process.argv[3]||'../Lesni-vyprava-jehlici-navrhy.html',doc)
