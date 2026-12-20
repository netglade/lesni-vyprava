import {area,moisture,treadAt} from './ecology.js'
import {mossCover} from './light.js'
import {floorSample} from './litter-field.js'
import {footprints} from './groundcover.js'
import {coniferRadius} from './regrowth.js'
import {isPlaying,leafBrushes,needleBrushes,playRecording} from './audio.js'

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

// Maximum silent lead-in to trim from the four takes, in seconds.
const brushTrim=[.275,.23,.23,.13]

// Allow the sleeve to enter the broadleaf bend zone (thicket.js) or
// reach the tips of the lower whorl. Neighbouring crowns can overlap.
export function saplingBrush({saplings,conifers}){
  const trees=footprints(),touching=new Set()
  for(const group of [saplings,conifers])for(const {x,z,s} of group){
    const needles=group===conifers
    const r=needles?.20+.90*coniferRadius(x,z,s):.43+.39*s-.14
    const tree=trees.add(x,z,r)
    tree.needles=needles
    tree.size=Math.min(1,.24+.76*s/(needles?2.55:1.85))
  }
  return ({x,z,yaw,photo},ux,uz,speed)=>{
    if(photo||!(speed>0))return
    for(const tree of touching){
      if((tree.x-x)**2+(tree.z-z)**2>(tree.r+.14)**2)touching.delete(tree)
    }
    const nearby=trees.cellAt(x,z)
    if(!nearby)return
    for(const tree of nearby){
      const {r,needles}=tree,dx=tree.x-x,dz=tree.z-z,d2=dx*dx+dz*dz
      if(touching.has(tree)||d2>=r*r)continue
      // Project onto the actual walk, including strafing. Start at most
      // one rustle's lead time before the shoulder passes the stem.
      const ahead=Math.max(0,dx*ux+dz*uz),lead=ahead/speed
      if(lead>.36)continue
      const gap=Math.hypot(dx-ux*ahead,dz-uz*ahead)
      const strength=tree.size*(1-gap/r)
      const take=strength<.21?0:strength<.50?1:strength<.76?2:3
      // Wait until the sleeve actually presses into the branches before
      // committing to a deep pass. The player can still turn at the tips.
      if(take>=2&&d2>(r-.10)**2)continue
      touching.add(tree)
      // Leaf takes already favour the left sleeve, needles the right.
      const right=dx*Math.cos(yaw)+dz*Math.sin(yaw)
      const side=needles?-1:1
      const balance=side*Math.max(0,Math.min(.74,.37+side*1.5*right))
      const gain=Math.min(1,.67+strength)
      const offset=Math.min(brushTrim[take],(needles?.44:.48)-lead)
      playRecording((needles?needleBrushes:leafBrushes)[take],{offset,balance,gain})
    }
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
