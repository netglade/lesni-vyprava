import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const here=dirname(fileURLToPath(import.meta.url))
const dist=resolve(process.argv[2]||'../houbarska-vyprava/dist')
const out=resolve(process.argv[3]||'preview')
if(dist===out)throw Error('Náhled má mít vlastní adresář.')
mkdirSync(out,{recursive:true})
const patch=(key,parts)=>{
  let code=readFileSync(join(dist,key),'utf8')
  for(const [a,b] of parts){
    if(!code.includes(a))throw new Error(key+': '+a)
    code=code.replace(a,b)
  }
  writeFileSync(join(out,key),code)
}
copyFileSync(join(here,'lesni-svetlo.js'),join(out,'lesni-svetlo.js'))
patch('forest.js',[
  ["import {orchard}", "import {forestFinish} from './lesni-svetlo.js'\nimport {orchard}"],
  ["const fruit=orchard(scene,world,random(world.seed^941328),plane,shadowMat)",`const finish={value:new T.Vector3(0,0,0)}
  const fruit=orchard(scene,world,random(world.seed^941328),plane,shadowMat,forestFinish(uniforms,finish))`],
  ["obstacles:[...objects.obstacles", "setFinish(a,b,c){finish.value.set(a,b,c)},\n    obstacles:[...objects.obstacles"]
])
patch('fruit.js',[
  ["random,plane,shadowMat){","random,plane,shadowMat,coatFruit=()=>{}){"],
  ['this.base=cutBase(f)','this.base=cutBase(f);coatFruit(this.base,f)'],
  ['item.model.rotation.y=angle','coatFruit(item.model.children[0],f)\n      item.model.rotation.y=angle']
])
patch('mushrooms.js',[
  ['geo.userData.stipe=[firstStipe,lastStipe];','geo.userData.stipe=[firstStipe,lastStipe];geo.userData.stipeHeight=stemTop*tall*.001;'],
  ['drawStem(row,38);','drawStem(row,38);\n    const stemVertices=S.p.length/3;'],
  ['base.castShadow=base.receiveShadow=true;', 'base.geometry.userData.stipe=[0,stemVertices];base.geometry.userData.stipeHeight=stemTop*tall*.001;\n    base.castShadow=base.receiveShadow=true;']
])
