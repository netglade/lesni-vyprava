import * as T from './vendor/three.module.min.js'
import {HDRLoader} from './vendor/HDRLoader.js'
let reflection
export function environment(){
  if(!reflection){
    reflection=new HDRLoader().loadAsync('./art/forest.hdr').then(tex=>{
      tex.mapping=T.EquirectangularReflectionMapping
      return tex
    }).catch(()=>null)
  }
  return reflection
}
