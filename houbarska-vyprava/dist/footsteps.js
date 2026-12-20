import {area,moisture,treadAt} from './ecology.js'
import {mossCover} from './light.js'
import {floorSample} from './litter-field.js'
import {footprints} from './groundcover.js'
import {isPlaying,playRecording} from './audio.js'

// Use the same worn edge, moss patches and fallen needles as the ground shader.
export function footing({trees,month},x,z){
  if(treadAt(x,z).edge<1)return 'path'
  if(mossCover(x,z,month,trees)>.48)return 'moss'
  if(moisture(x,z)>.71)return 'mud'
  const [leaves,fir,pine]=floorSample(trees,x,z)
  const needles=fir+pine-fir*pine
  if(Math.max(leaves,needles)>.18)return needles>leaves?'needles':'leaves'
  const stand=area(x,z)
  if(stand==='okraj')return 'moss'
  return stand==='smrk'||stand==='borovice'?'needles':'leaves'
}

// Follow the bend radius in thicket.js. Start a little inside the canopy
// and wait for the leaves to straighten before allowing another pass.
export function saplingBrush(saplings){
  const trees=footprints(),inset=.14
  for(const {x,z,s} of saplings)trees.add(x,z,.43+.39*s-inset)
  let touching=false
  return ({x,z,yaw,photo},moved)=>{
    if(photo||!(moved>0))return
    const tree=trees.find(x,z,touching?inset:0)
    if(!tree){touching=false;return}
    if(touching)return
    touching=true
    // The stereo take already grazes the left sleeve. Keep that side
    // untouched and pan across the listener for trees on the right.
    const right=(tree.x-x)*Math.cos(yaw)+(tree.z-z)*Math.sin(yaw)
    playRecording('sapling',{offset:.17,balance:Math.max(0,Math.min(.74,.37+1.5*right))})
  }
}

// Each surface take contains eight alternating contacts at walking pace.
// Trigger one per 94 cm actually travelled, even when running or crouching.
const spacing=.94,period=spacing/2.56,lead=.105
export function footsteps(world,fronds,rand=Math.random){
  // Count only steps on leaves or needles. Start partway through a gap.
  const snapAfter=(min,max)=>min+Math.floor(rand()*(max-min+1))
  let distance=0,index=0,brush=0,untilSnap=snapAfter(30,80)
  return (player,moved)=>{
    if(player.photo)return
    distance+=moved
    if(distance<spacing)return
    distance%=spacing
    if(!isPlaying())return
    const {x,z}=player,ground=footing(world,x,z)
    playRecording('step-'+ground,{offset:.42+index*period-lead,duration:period})
    index=(index+1)%8
    if((ground==='leaves'||ground==='needles')&&--untilSnap<=0){
      // The branch gives way 64 ms after the foot starts bearing weight.
      playRecording(rand()<.5?'twig-a':'twig-b',{offset:.48-lead-.064})
      untilSnap=snapAfter(70,190)
    }
    if(--brush<=0&&fronds(x,z).gap<.16){
      // The two halves of the take brush past opposite legs.
      playRecording('brush',{offset:rand()<.5?.22:1.6,duration:1.28})
      brush=7
    }
  }
}
