import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const files=[['forest_leaves_02','2k','ground'],['pine_bark','2k','bark'],['brown_leather','1k','gloves']]
function get(url){
  return execFileSync('curl',['--max-time','35','-fsSL',url],{maxBuffer:12e6})
}
for(const [id,res,name] of files){
  try{
    const options=JSON.parse(get('https://api.polyhaven.com/files/'+id))
    for(const [type,tag] of [['Diffuse',''],['nor_gl','-n']]){
      const asset=options[type]?.[res]?.jpg
      if(!asset||!asset.url.startsWith('https://dl.polyhaven.org/file/ph-assets/Textures/')){console.warn(id,Object.keys(options));continue}
      const content=get(asset.url)
      if(createHash('md5').update(content).digest('hex')!==asset.md5)throw new Error('Neúplný přenos')
      writeFileSync('dist/art/'+name+tag+'.jpg',content)
      console.log(id,type,content.length)
    }
  }catch(e){console.error(id,e.message)}
}
