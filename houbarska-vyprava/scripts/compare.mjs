import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const root=resolve(process.argv[2]||'..')
const data=['smrcina-pred-foto','smrcina-po-foto','koruny-pred','koruny-po'].map(x=>'data:image/jpeg;base64,'+readFileSync(root+'/'+x+'.jpg').toString('base64'))
const css=`
*{box-sizing:border-box}
body{margin:0;background:#101f1b;color:#f9f2d9;font:16px/1.45 system-ui,sans-serif}
main{width:min(94vw,1320px);margin:clamp(22px,5vh,68px) auto}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
h1{font:500 clamp(31px,4vw,48px)/1.15 Georgia,serif;margin:0}
small{display:block;color:#dcc089;letter-spacing:3px;font-size:11px;font-weight:700;margin-bottom:8px}
nav{display:flex;gap:4px;padding:4px;border:1px solid #53675b;border-radius:28px}
button{color:inherit;background:none;border:0;border-radius:22px;padding:10px 19px;font:600 14px system-ui;cursor:pointer}
button[aria-pressed=true]{background:#f6d79a;color:#192f26}
figure{margin:24px 0 16px;position:relative;overflow:hidden;border-radius:16px;background:#1a2c25;aspect-ratio:16/9;box-shadow:0 12px 40px #0004;--x:41%}
img{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#past{clip-path:inset(0 calc(100% - var(--x)) 0 0)}
.line{pointer-events:none;position:absolute;top:0;bottom:0;left:var(--x);background:#fff4d8;width:2px;box-shadow:0 0 10px #0008}
.line b{position:absolute;left:1px;top:50%;transform:translate(-50%,-50%);border-radius:50%;display:grid;place-items:center;width:44px;height:44px;background:#fff2cf;color:#193024;font-size:23px}
input{position:absolute;inset:0;cursor:ew-resize;width:100%;height:100%;margin:0;opacity:0}
figure:focus-within{outline:2px solid #f6d79a;outline-offset:4px}
footer{color:#c3cabc;font-size:14px}
footer span{font-weight:700;color:#f9f2d9}
@media(max-width:650px){footer{font-size:13px}footer div{order:3;flex-basis:100%}.line b{width:30px;height:30px;font-size:17px}figure{border-radius:9px}}
`
function start(images){
  const scene=document.querySelector('figure'),range=document.querySelector('input'),buttons=[...document.querySelectorAll('button')]
  function update(){
    scene.style.setProperty('--x',range.value+'%')
    range.setAttribute('aria-valuetext',range.value+' % původní verze')
  }
  function change(i){
    document.getElementById('past').src=images[2*i]
    document.getElementById('now').src=images[2*i+1]
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
  }
  buttons.forEach((b,i)=>b.onclick=()=>change(i))
  range.oninput=update;update();change(0)
}
writeFileSync(root+'/Lesni-vyprava-srovnani-4.html',`<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lesní výprava · Před a po</title><style>${css}</style><main><header><div><small>LESNÍ VÝPRAVA</small><h1>Stejné místo v září</h1></div><nav aria-label="Poloha kamery"><button aria-pressed="true">Podrost</button><button aria-pressed="false">Koruny</button></nav></header><figure><img id="now" alt="Nová verze smrčiny"><img id="past" alt="Původní verze téhož lesa"><div class="line" aria-hidden="true"><b>↔</b></div><input aria-label="Podíl původního záběru" type="range" min="0" max="100" value="41" step=".1"></figure><footer><span>Původní les</span><div>Táhni dělicí čáru nebo použij šipky na klávesnici.</div><span>Nový les</span></footer></main><script>(${start.toString()})(${JSON.stringify(data)})</script></html>`)
