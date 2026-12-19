import {readFileSync as file,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(dirname(fileURLToPath(import.meta.url)))
const base='../houbarska-vyprava/dist/'
const read=p=>file(p,'utf8')
const urls=p=>file(base+p,'base64')
const modules=new Map()
function load(key){
  if(modules.has(key))return
  const path=/^(puvodni|prvni|navrh)\//.test(key)?key:base+key
  let code=read(path).replace(/\bfrom\s*["'](\.\.?\/[^"']+\.js)["']/g,(_,name)=>{
    const dep=name==='./mushrooms.js'?join(dirname(key),name):name.startsWith('./vendor/')||name==='./reflection.js'?name.slice(2):join(dirname(key),name)
    load(dep)
    return 'from "local:'+dep+'"'
  })
  // All three renderers need the same HDR reflections on their very first frame.
  if(key.endsWith('/specimen.js'))code+='\ndisplay=makeDisplay();export {draw}'
  modules.set(key,code)
}
for(const version of ['puvodni','prvni','navrh'])load(version+'/specimen.js')
load('navrh/atlas.js')
const fonts=read(base+'game.css').split('\n').filter(l=>l.startsWith('@font-face')).join('\n').replace(/url\((vendor\/[^)]+)\)/g,(_,p)=>'url(data:font/woff2;base64,'+urls(p)+')')
async function start(sources,hdr){
  const mods={}
  for(const [name,source] of sources){
    const text=source.replace(/"local:([^"]+\.js)"/g,(_,k)=>JSON.stringify(mods[k]))
    mods[name]=URL.createObjectURL(new Blob([text],{type:'text/javascript'}))
  }
  const three=await import(mods['vendor/three.module.min.js'])
  const forest=URL.createObjectURL(new Blob([Uint8Array.from(atob(hdr),s=>s.charCodeAt(0))]))
  three.DefaultLoadingManager.setURLModifier(p=>p.endsWith('forest.hdr')?forest:p)
  const {environment}=await import(mods['reflection.js'])
  const [{draw:before},{draw:first},{draw:after},{species}]=await Promise.all([
    import(mods['puvodni/specimen.js']),import(mods['prvni/specimen.js']),
    import(mods['navrh/specimen.js']),import(mods['navrh/atlas.js']),environment()
  ])
  await compare(before,first,after,species)
}
const script=read('porovnat.js')+'\n;('+start.toString()+')('+JSON.stringify([...modules])+',"'+urls('art/forest.hdr')+'").catch(e=>{console.error(e);document.querySelector("#loading").textContent="Pro srovnání otevři soubor v prohlížeči s WebGL 2."})'
const licenses=['three','fraunces','nunito-sans'].map(s=>read(base+'vendor/LICENSE-'+s+'.txt')).join('\n')
writeFileSync('../Lesni-vyprava-atlas-srovnani.html',read('srovnani.html').replace('/*FONTS*/',()=>fonts).replace('/*APP*/',()=>script.replace(/<\/script/gi,'<\\/script'))+'\n<!--'+licenses.replaceAll('-->','-- >')+'-->')
