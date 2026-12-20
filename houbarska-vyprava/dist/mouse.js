// Pointer lock reports relative motion, unlike dragging the scene on a phone.
export function lookAround(player,dx,dy){
  const speed=.0025/(player.zoom||1)
  player.yaw+=dx*speed
  player.pitch=Math.max(-1.47,Math.min(1.56,player.pitch-dy*speed))
}

export function mouseLock(canvas,onEscape,onError){
  const doc=canvas.ownerDocument
  const locked=()=>doc.pointerLockElement===canvas
  let wanted=false,active=false
  function failed(){
    if(!wanted||active)return
    wanted=false
    onError()
  }
  function request(){
    if(wanted||!canvas.requestPointerLock||doc.hidden)return
    wanted=true
    try{
      // Some browsers only signal denial via pointerlockerror.
      canvas.requestPointerLock()?.catch(failed)
    }catch{failed()}
  }
  function release(){
    wanted=active=false
    if(locked())doc.exitPointerLock()
  }
  doc.addEventListener('pointerlockerror',failed)
  doc.addEventListener('pointerlockchange',()=>{
    if(locked()){
      if(!wanted)doc.exitPointerLock() // A dialog opened while the request was pending.
      else active=true
    }else if(active){
      wanted=active=false
      onEscape()
    }
  })
  return {request,release,locked}
}
