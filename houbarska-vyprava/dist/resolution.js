// Scale both axes in small steps. A single slow frame (e.g. creating a new
// patch of moss) must not permanently reduce the detail of a find.
const scales=[1,.91,.83,.76,.69]
export function adaptiveResolution(){
  let level=0,elapsed=0,frames=0,slow=0,fast=0,hold=0,retry=0
  function clear(){
    elapsed=frames=slow=fast=0
  }
  function reset(){
    level=hold=retry=0
    clear()
  }
  function frame(dt){
    if(!(dt>.001&&dt<.5)){clear();return scales[level]}
    retry=Math.max(0,retry-dt)
    if(hold>0){hold-=dt;return scales[level]}
    elapsed+=dt;frames++
    if(elapsed<1.2)return scales[level]
    const fps=frames/elapsed
    slow=fps<26?slow+elapsed:0
    // A display capped at 30 Hz can still try a higher step after a long
    // steady stretch. Back off for a while if the trial proves too costly.
    fast=fps>=29.4?fast+elapsed:0
    if(level<scales.length-1&&(slow>=2.4||fps<20)){
      level++
      fast=slow=0
      hold=.8
      retry=8
    }else if(level>0&&!retry&&fast>=(fps>=35?4.8:12)){
      level--
      fast=slow=0
      hold=1.2
    }
    elapsed=frames=0
    return scales[level]
  }
  return {frame,clear,reset}
}
