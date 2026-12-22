import {FileLoader} from './vendor/three.module.min.js'
import {texturePath} from './mobile.js'

// The menu needs straight alpha, the forest needs premultiplied alpha.
// Share the encoded WebP, so neither has to convert the other's pixels.
let leaves
export function leafAtlas(){
  if(!leaves)leaves=new FileLoader().setResponseType('blob')
    .loadAsync(texturePath('listovi.webp')).catch(error=>{leaves=null;throw error})
  return leaves
}

export async function forestLeaves(loader){
  const url=URL.createObjectURL(await leafAtlas())
  try{return await loader.loadAsync(url)}
  finally{URL.revokeObjectURL(url)}
}
