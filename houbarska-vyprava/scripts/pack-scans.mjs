// Convert CC0 glTF primitives to one offline buffer. Simplification happens
// during export, preserving UV seams. The browser only needs typed arrays.
import {MeshoptSimplifier as simplify} from 'meshoptimizer'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
await simplify.ready
const src=resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||'/private/tmp/lesni-scans')+'/'
const output='dist/art/'
const library={
  fern:['fern_02',0],sprigs:['moss_01',0],grass:['grass_medium_01',0],
  sorrel:['shrub_sorrel_01',0],twig:['dry_branches_medium_01',750],
  oldoak:['tree_stump_01',6400],stump:['tree_stump_02',6500],
  fallen:['dead_tree_trunk',6700],timber:['dead_tree_trunk_02',9800],
  block:['rock_moss_set_01',1350],
}
const maps={needles:'forrest_ground_03',trail:'forest_ground_05',litter:'forest_leaves_04',knot:'knotted_pine_bark',oak:'jolcham_oak_bark_01',firtips:'fir_tree_01',pinetips:'pine_tree_01'}
const foliage=new Set(['fern','grass','sprigs','sorrel','firtips','pinetips'])
function packMap(name,id){
  const pic=(suffix,q,ext='.jpg')=>execFileSync('cwebp',['-quiet','-q',q+'','-mt',src+id+suffix+ext,'-o',output+name+suffix+'.webp'])
  pic('',name==='sprigs'||name==='fern'?91:86)
  if(foliage.has(name))pic('-a',93,'.png')
  if(!['sprigs','sorrel','grass','firtips','pinetips','twig','litter'].includes(name))pic('-n',76)
}
const header={},chunks=[]
let size=0
function write(bytes){
  const off=size
  chunks.push(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength))
  size+=bytes.byteLength
  if(size%4){chunks.push(Buffer.alloc(4-size%4));size+=4-size%4}
  return off
}
for(const [name,[id,goal]] of Object.entries(library)){
  const json=JSON.parse(readFileSync(src+id+'.gltf')),bin=readFileSync(src+id+'.bin')
  const array=i=>{
    const a=json.accessors[i],b=json.bufferViews[a.bufferView],n={VEC2:2,VEC3:3,SCALAR:1}[a.type]
    if(b.byteStride&&b.byteStride!==n*4)throw Error('stride')
    const A={5126:Float32Array,5123:Uint16Array,5125:Uint32Array,5121:Uint8Array}[a.componentType]
    return new A(bin.buffer,bin.byteOffset+(b.byteOffset||0)+(a.byteOffset||0),n*a.count)
  }
  header[name]=[]
  for(const node of json.nodes){
    const prim=json.meshes[node.mesh].primitives[0],a=prim.attributes
    const pos=array(a.POSITION),norm=array(a.NORMAL),uv=array(a.TEXCOORD_0),original=Uint32Array.from(array(prim.indices))
    if(name==='grass'&&original.length>3500)continue
    const build=target=>{
      let ix=original.slice()
      if(target&&ix.length>target*3)[ix]=simplify.simplify(ix,pos,3,target*3,.08)
      const [remap,count]=simplify.compactMesh(ix)
      if(count>65535)throw Error('index range')
      const data=new Float32Array(count*8)
      for(let i=0;i<remap.length;i++){
        const j=remap[i]*8
        if(j>=data.length)continue
        for(let k=0;k<3;k++){
          data[j+k]=pos[i*3+k];data[j+3+k]=norm[i*3+k]
        }
        data[j+6]=uv[i*2];data[j+7]=1-uv[i*2+1]
      }
      return {vo:write(data),count,io:write(Uint16Array.from(ix)),length:ix.length}
    }
    const model=build(goal)
    if(goal&&name!=='twig')model.far=build(name==='block'?174:Math.floor(goal*.115))
    header[name].push(model)
  }
  console.log(name,header[name].map(p=>p.length/3).join(','),header[name][0].far?.length/3||'')
  maps[name]=id
}
const desc=Buffer.from(JSON.stringify(header)),prefix=Buffer.alloc(Math.ceil((desc.length+4)/4)*4)
prefix.writeUInt32LE(desc.length);prefix.set(desc,4)
writeFileSync(output+'les.bin',Buffer.concat([prefix,...chunks]))
if(!process.argv.includes('--geometry-only')){
  for(const [name,id] of Object.entries(maps))packMap(name,id)
}
