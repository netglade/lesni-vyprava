// Keep the comparison in a separate directory. Validate the integration
// points first so a changed renderer cannot silently produce five identical shots.
import {readFileSync,writeFileSync,cpSync,realpathSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,join,relative,sep} from 'node:path'

const here=fileURLToPath(new URL('.',import.meta.url))
const dist=realpathSync(resolve(here,'../../dist'))
const dest=resolve(process.argv[2]||'../Lesni-vyprava-ukazky-pudy')
const target=existsSync(dest)?realpathSync(dest):dest
if(target===dist||target.startsWith(dist+sep)||dist.startsWith(target+sep))throw Error('Zvol samostatný cílový adresář.')
const read=(name,dir=here)=>readFileSync(join(dir,name),'utf8')
function once(src,from,to){
  const i=src.indexOf(from)
  if(i<0||src.indexOf(from,i+from.length)>=0)throw Error('Chybí jednoznačné místo pro úpravu: '+from)
  return src.slice(0,i)+to+src.slice(i+from.length)
}
function groundBlock(src,marker,body){
  const terminator='\n'+marker.match(/^ */)[0]+'#endif'
  const from=src.indexOf(marker),end=src.indexOf(terminator,from)
  if(from<0||end<0)throw Error('Chybí blok GROUND pro náhled povrchů.')
  return once(src,src.slice(from,end+terminator.length),body)
}

const layer=once(read('vrstva.glsl'),'/* MOSS */',read('mech.glsl').trimEnd())
const ground=once(read('vychozi.glsl'),'    /* PROPOSALS */',layer.trimEnd())
let light=groundBlock(read('light.js',dist),'#ifdef GROUND\nuniform sampler2D fibreMap;',
  '#ifdef GROUND\nuniform sampler2D fibreMap;\nuniform float proposal;\n#endif')
// Replace only the terrain branch in main(), keeping the common lighting,
// trees and the other shader variants from the current game.
light=groundBlock(light,'  #ifdef GROUND\n    vec2 soil=',ground.trimEnd())

// Reuse the game's one cached fibre texture. Override the debris module
// only in this copy, so there is never a second layer of moving cones.
let forest=read('forest.js',dist)
for(const part of ["import {debris} from './debris.js'",'fibreMap:{value:fibreMap}',"'vrstva'",'cones.move(player)','cones.dispose()']){
  if(!forest.includes(part))throw Error('Vykreslení lesa se změnilo. Chybí '+part)
}
forest=once(forest,'  const mats={wood:', '  uniforms.proposal={value:0}\n  const mats={wood:')
forest=once(forest,'    obstacles:[','    proposal(n){uniforms.proposal.value=n},\n    obstacles:[')
const key='r.x,r.y,eye.fov,size.x,size.y'
const lens=once(read('lens.js',dist),key,key+',light.proposal.value')
const staged=new Map([
  ['light.js',light],['forest.js',forest],['lens.js',lens],
  ['debris.js',read('drobnosti.js')],['index.html',read('pohledy.html')]
])
if(!existsSync(join(dist,'art','vrstva.webp')))throw Error('Nejprve spusť node scripts/podlozi/vlakna.mjs.')
cpSync(dist,target,{recursive:true,filter:file=>!staged.has(relative(dist,file))})
for(const [file,source] of staged)writeFileSync(join(target,file),source)
console.log('Náhled čtyř povrchů je ve složce '+target)
