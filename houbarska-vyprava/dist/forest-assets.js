import * as T from './vendor/three.module.min.js'
import {handData} from './glove.js'
import {scans} from './details.js'
import {environment} from './reflection.js'
import {mobile,texturePath} from './mobile.js'

let assets
export function textures(){
  if(!assets){
    const loader=new T.TextureLoader()
    assets=Promise.all(['listovi','mech','povrchy','bark','bark-n','ground','ground-n','gloves','gloves-n','letorosty','vrstva'].map(async name=>{
      const ext=['listovi','mech','povrchy','letorosty','vrstva'].includes(name)?'.webp':'.jpg'
      const tex=await loader.loadAsync(texturePath(name+ext))
      if(name==='listovi'||name==='letorosty')tex.premultiplyAlpha=true
      if(name==='gloves')tex.colorSpace=T.SRGBColorSpace
      if(!['listovi','povrchy','letorosty'].includes(name))tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.anisotropy=name==='vrstva'?6:4
      return tex
    })).catch(e=>{assets=null;throw e})
  }
  return assets
}
export function preload(){
  // On phones, wait for the animated menu to release its WebGL context.
  if(mobile)return
  handData().catch(()=>{});textures().catch(()=>{});scans().catch(()=>{});environment()
}
