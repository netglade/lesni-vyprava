import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {writeFileSync,mkdirSync,readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
const dir=resolve(process.argv[2]||'/private/tmp/lesni-scans')
mkdirSync(dir,{recursive:true})
const mesh='fern_02 moss_01 tree_stump_01 tree_stump_02 dead_tree_trunk dead_tree_trunk_02 rock_moss_set_01 grass_medium_01 shrub_sorrel_01 dry_branches_medium_01'.split(' ')
const surface='forest_ground_05 forrest_ground_03 jolcham_oak_bark_01 knotted_pine_bark forest_leaves_04'.split(' ')
const get=async url=>(await promisify(execFile)('curl',['-fsSL','--max-time','60','--retry','2',url],{maxBuffer:24e6,encoding:'buffer'})).stdout
const jobs=[]
async function file(key,info){
  if(!info?.url?.startsWith('https://dl.polyhaven.org/file/ph-assets/'))throw Error(key)
  const path=dir+'/'+key
  if(existsSync(path)&&readFileSync(path).length===info.size)return
  const data=await get(info.url)
  if(createHash('md5').update(data).digest('hex')!==info.md5)throw Error(key+' checksum')
  writeFileSync(path,data)
}
for(const id of [...mesh,...surface,'fir_tree_01','pine_tree_01']){
  const json=dir+'/'+id+'.json'
  if(!existsSync(json))writeFileSync(json,await get('https://api.polyhaven.com/files/'+id))
  const ob=JSON.parse(readFileSync(json))
  const add=(name,info)=>jobs.push(()=>file(id+name,info))
  if(mesh.includes(id)){
    const info=ob.gltf['1k'].gltf
    add('.gltf',info);add('.bin',info.include[id+'.bin'])
    if(ob.Alpha)add('-a.png',ob.Alpha['1k'].png||ob.Alpha['1k'].jpg)
  }
  if(ob.twig_alpha){
    add('-a.png',ob.twig_alpha['2k'].png)
    add('.jpg',ob.twig_diff['2k'].jpg||ob.twig_diff['2k'].png)
    if(id==='fir_tree_01'){
      add('-trunk.jpg',ob.trunk_a_diff['2k'].jpg||ob.trunk_a_diff['2k'].png)
      add('-trunk-n.jpg',ob.trunk_a_nor_gl['2k'].jpg||ob.trunk_a_nor_gl['2k'].png)
    }
  }else{
    const res=['forrest_ground_03','forest_ground_05','fern_02','rock_moss_set_01'].includes(id)?'2k':'1k'
    for(const [key,name] of [['Diffuse','.jpg'],['nor_gl','-n.jpg']]){
      const asset=ob[key][res]
      add(name,asset.jpg||asset.png)
    }
  }
}
async function worker(){
  while(jobs.length){
    try{await jobs.shift()()}catch(e){console.error(e.message.slice(0,200));process.exitCode=1}
  }
}
await Promise.all(Array.from({length:5},worker))
