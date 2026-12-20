import {duffBuilder,restoreScans} from './duff.js'
import {fruitGeometry} from './mushrooms.js'
import {stemSoil} from './fruit-light.js'
import {sunProfile} from './fruit-shadow.js'
import {packGeometry} from './geometry-transfer.js'

function specimen({f,angle,site,cover},buffers){
  const {id,variant,condition}=f
  const {geometry:foot}=fruitGeometry(id,variant,condition,'base',{site})
  stemSoil(foot,f,site)
  const data={foot:packGeometry(foot,buffers)}
  if(!f.taken){
    const {geometry,roughness}=fruitGeometry(id,variant,condition,'whole',{cover,site})
    stemSoil(geometry,f,site)
    data.body=packGeometry(geometry,buffers)
    data.roughness=roughness
    data.profile=sunProfile(geometry,angle)
    buffers.push(data.profile.bounds.buffer)
  }
  return data
}

let buildTile
self.onmessage=({data})=>{
  if(data.tiles){
    restoreScans(data.tiles)
    buildTile=duffBuilder(data.world,data.tiles)
    return
  }
  const buffers=[]
  let result
  if(data.f)result=specimen(data,buffers)
  else{
    const {geometry,patches}=buildTile(data.tile)
    for(const {pixels} of patches)buffers.push(pixels.buffer)
    result={geometry:packGeometry(geometry,buffers),patches}
  }
  self.postMessage({id:data.id,result},buffers)
}
