import {scenes,titleAsset} from './title-scenes.js'

// Choose once so that preloading and the renderer always share the same maps.
// A narrow browser window or a touchscreen with a mouse remains full detail.
export const mobile=!!globalThis.matchMedia?.('(pointer: coarse) and (hover: none)').matches&&!matchMedia('(any-pointer: fine)').matches

// Widths for scripts/mobile-textures.mjs. Bake the smaller files ahead of time
// so the phone never has to decode the full-size image or keep a canvas copy.
export const mobileWidths=new Map()
for(const name of ['bark','ground']){
  for(const suffix of ['','-n'])mobileWidths.set(name+suffix+'.jpg',1024)
}
for(const name of ['block','fern','needles','trail','finebark','ridged','firskin','flakes','tramy']){
  const width=['block','fern','needles','trail'].includes(name)?1024:768
  for(const suffix of ['','-n'])mobileWidths.set(name+suffix+'.webp',width)
}
for(const name of ['mech','povrchy','vrstva','letorosty','firtips','firtips-a'])mobileWidths.set(name+'.webp',1024)
mobileWidths.set('oak.webp',512)
mobileWidths.set('listovi.webp',1536)
for(const {id} of scenes)for(const part of ['hloubka.webp','pruchod.jpg','poster'])
  mobileWidths.set(titleAsset(id,part),1536)

export function texturePath(file,compact=mobile){
  return './art/'+(compact&&mobileWidths.has(file)?'mobile-'+file.replace(/\.jpg$/,'.webp'):file)
}
