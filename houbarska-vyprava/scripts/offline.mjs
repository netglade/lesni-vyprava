/** Package the exact static build in a self-contained, file:// friendly HTML. */
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {dirname, join, extname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {gameVersion} from './version.mjs'
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const read=(key,encoding='utf8')=>readFileSync(join(root,key),encoding)
const mime={'.bin':'application/octet-stream','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.hdr':'application/octet-stream','.mp3':'audio/mpeg'}
const uri=key=>'data:'+mime[extname(key)]+';base64,'+read(key,'base64')
const emblem=uri('emblem.svg')
const atlas=process.argv.includes('--modely')
const entry=atlas?'modely.js':'app.js',style=atlas?'modely.css':'game.css'
const files=readdirSync(join(root,'art')).filter(f=>!f.startsWith('.')&&!f.endsWith('.gz')&&
  (!atlas||!/\.mp3$|(?:^|-)hloubka\.webp$|(?:^|-)koruny\.bin$|(?:^|-)pruchod\.jpg$|^(pesina|hrib|brizy|paseka)\.jpg$/.test(f)))
const images=Object.fromEntries(files.map(f=>['./art/'+f,[mime[extname(f)],read('art/'+f,'base64')]]))
const modules=new Map()
function collect(key){
  if(modules.has(key))return
  // A file:// worker cannot reliably import the page's other Blob URLs.
  // Bundle its graph at export time and start it as one classic script.
  const txt=read(key).replace(/new Worker\(new URL\(['"](\.\.?\/[^'"]+\.js)['"],\s*import\.meta\.url\),\s*\{type:['"]module['"]\}\)/g,(_,name)=>{
    const dep=join(dirname(key),name)
    const bundle=buildSync({entryPoints:[join(root,dep)],bundle:true,format:'iife',write:false,minify:true})
    modules.set(dep,bundle.outputFiles[0].text)
    return 'new Worker("local:'+dep+'")'
  }).replace(/\b(from\s*|import\(\s*)["'](\.\.?\/[^"']+\.js)["']/g,(_,prefix,name)=>{
    const dep=join(dirname(key),name)
    collect(dep)
    return prefix+'"local:'+dep+'"'
  }).replaceAll('./emblem.svg',emblem)
  modules.set(key,txt)
}
collect(entry)
const licenses=['three','fraunces','nunito-sans','glitchless','webmcp'].map(name=>read('vendor/LICENSE-'+name+'.txt')).join('\n')
const css=read(style).replace(/url\((vendor\/.+?\.woff2)\)/g,(_,key)=>'url('+uri(key)+')')
// Every dependency has already been assigned its own local Blob URL when the
// parent module is constructed. No filesystem reads or loopback requests occur.
async function launch(assets,sources){
  const textures={}
  // Decode each requested asset once, including textures shared by title shots.
  function resolveAsset(name){
    if(!Object.hasOwn(assets,name))return name
    if(textures[name])return textures[name]
    const [type,base64]=assets[name]
    const str=atob(base64),data=new Uint8Array(str.length)
    for(let i=0;i<str.length;i++)data[i]=str.charCodeAt(i)
    return textures[name]=URL.createObjectURL(new Blob([data],{type}))
  }
  const modules={}
  for(const [name,source] of sources){
    const text=source.replace(/"local:([^"]+\.js)"/g,(_,dependency)=>JSON.stringify(modules[dependency]))
    modules[name]=URL.createObjectURL(new Blob([text],{type:'text/javascript'}))
  }
  const three=await import(modules['vendor/three.module.min.js'])
  three.DefaultLoadingManager.setURLModifier(resolveAsset)
  await import(modules[sources.at(-1)[0]])
}
const script='('+launch.toString()+')('+JSON.stringify(images)+','+JSON.stringify([...modules])+').catch(e=>{console.error(e);document.getElementById("notice").hidden=false;document.getElementById("notice").textContent="Hru nelze načíst. Otevři soubor v běžném prohlížeči s podporou WebGL 2."})'
const html=read(atlas?'modely.html':'index.html').replace(/^.*<link rel="(?:module)?preload".*\n/gm,'')
  .replace('<script type="module" src="./startup.js"></script>','')
  .replace('<script defer src="./version.js"></script>','')
  .replace(/(<a class="gameVersion" [^>]+>)[^<]*/,(_,link)=>link+gameVersion())
  .replace(/href="\.\/([^"]+\.(?:png|svg))"/g,(_,key)=>'href="'+uri(key)+'"')
  .replace('<link rel="stylesheet" href="./'+style+'">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="./'+entry+'"></script>',()=>'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>\n<!--\n'+licenses.replaceAll('-->','-- >')+'\n-->')
const file=resolve(process.argv.slice(2).find(a=>a!=='--modely')||(atlas?'../Lesni-vyprava-atlas-modelu.html':'../Lesni-vyprava.html'))
writeFileSync(file,html)
console.log(file,modules.size+' modulů, '+files.length+' materiálů, '+(Buffer.byteLength(html)/1048576).toFixed(1)+' MiB')
