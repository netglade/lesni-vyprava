import * as T from './vendor/three.module.min.js'
import {forestLeaves} from './leaf-atlas.js'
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
      const tex=name==='listovi'?await forestLeaves(loader):await loader.loadAsync(texturePath(name+ext))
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

// Keep two taps on the colour layers at grazing angles. The three relief
// maps contribute only to the blended normal and can use trilinear filtering.
// Photos and the close-up during harvesting use the original 4x/6x filters.
export function groundFiltering(renderer,uniforms){
  const max=renderer.capabilities.getMaxAnisotropy()
  if(max<=1)return ()=>{}
  const gl=renderer.getContext()
  const ext=renderer.extensions.get('EXT_texture_filter_anisotropic')
  const layers=[]
  for(const name of ['ground','moss','litter','trail','needles','fibreMap','groundN','trailN','needlesN']){
    const texture=uniforms[name].value
    const full=Math.min(max,texture.anisotropy)
    const walk=Math.min(full,name.endsWith('N')?1:2)
    if(walk===full)continue
    renderer.initTexture(texture)
    layers.push({texture,full,walk})
  }
  let walking=false
  return enabled=>{
    if(walking===enabled)return
    walking=enabled
    // Changing Texture.needsUpdate would upload the images again. Change
    // only the sampler parameter and keep Three's texture binding cache valid.
    const {state,properties}=renderer
    state.activeTexture(gl.TEXTURE0)
    for(const {texture,full,walk} of layers){
      const handle=properties.get(texture).__webglTexture
      if(!handle)continue
      state.bindTexture(gl.TEXTURE_2D,handle)
      gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,walking?walk:full)
    }
    state.unbindTexture()
  }
}
