import {environment} from './reflection.js'
import * as T from './vendor/three.module.min.js'
import {mushroom} from './mushrooms.js'
const cache=new Map(),atlasCaps=new Map()
const softness={klouzek:0,cervena:.5,smrk:2/3}
// Atlas lights are close and bright. Keep their finish local to the book,
// since the basket and forest also use the shared specimen materials.
function atlasCap(original,soft){
  // Young fruit bodies share one material across species.
  const key=original.id+'-'+soft
  if(!atlasCaps.has(key)){
    const cap=original.clone()
    // Interpolate the squared roughness used for the specular lobe.
    // Keep fine variations on the caps that still catch the light.
    const matte=Math.max(.82,original.roughness)
    cap.roughness=Math.sqrt(T.MathUtils.lerp(original.roughness**2,matte**2,soft))
    if(soft===1)cap.roughnessMap=null
    atlasCaps.set(key,cap)
  }
  return atlasCaps.get(key)
}
let display
function makeDisplay(){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  const scene=new T.Scene();scene.environmentIntensity=.41;environment().then(map=>scene.environment=map)
  const camera=new T.PerspectiveCamera(29,1,.002,5)
  const sky=new T.HemisphereLight(0xfffbef,0xe9dbbf,1.30)
  const sun=new T.DirectionalLight(0xfff0d7,2.16)
  sun.position.set(-4,6,3)
  const bounce=new T.DirectionalLight(0xdce9ff,.83);bounce.position.set(1,-2,3)
  const rim=new T.DirectionalLight(0xffdfa8,2.14);rim.position.set(2,2,-3)
  scene.add(sky,sun,bounce,rim)
  const target=new T.Vector3(),box=new T.Box3(),size=new T.Vector3()
  let model,r,uid,width,height
  return {
    render(id,variant,rx,ry,zoom,w,h,thumb=false,condition="normal",picked=false,atlas=false){
      const k=id+'-'+variant+'-'+condition+'-'+picked+'-'+atlas
      if(k!==uid){
        uid=k
        if(model)scene.remove(model)
        model=mushroom(id,variant,condition,false,picked)
        const soft=atlas?(softness[id]??1):0
        if(soft){
          const body=model.children[0]
          body.material=[atlasCap(body.material[0],soft),body.material[1]]
        }
        sun.intensity=T.MathUtils.lerp(2.16,1.82,soft)
        rim.intensity=T.MathUtils.lerp(2.14,1.12,soft)
        scene.environmentIntensity=T.MathUtils.lerp(.41,.31,soft)
        scene.add(model)
        box.setFromObject(model);box.getCenter(target);box.getSize(size)
        r=Math.max(size.y,size.x,size.z)*.5
      }
      if(w!==width||h!==height){
        width=w;height=h;renderer.setSize(w,h,false)
        camera.aspect=w/h;camera.updateProjectionMatrix()
      }
      const d=(thumb?4.94:5.25)*r/Math.min(1,camera.aspect)/zoom
      camera.position.set(Math.sin(ry)*Math.cos(rx)*d,Math.sin(rx)*d,Math.cos(ry)*Math.cos(rx)*d).add(target)
      camera.lookAt(target)
      renderer.render(scene,camera)
      return renderer.domElement
    }
  }
}
function draw(...args){display??=makeDisplay();return display.render(...args)}
export function thumbnail(id,variant=0,condition='normal',picked=false){
  const key=id+'-'+variant+'-'+condition+'-'+picked
  if(!cache.has(key)){
    const c=draw(id,variant,.25,-.43,1,266,206,true,condition,picked)
    if(cache.size>=128)cache.delete(cache.keys().next().value)
    cache.set(key,c.toDataURL('image/webp',.94))
  }
  return cache.get(key)
}
export function attachViewer(box,id,variant=0,condition="normal",picked=false,initialZoom=1){
  const atlas=!!box.closest('[data-page="atlas"]')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let rotY=-.32,rotX=.19,zoom=initialZoom,drag,auto=!reduced,dirty=true,last=0
  let width,height
  const pole=box.querySelector('.specimen'),btn=box.querySelector('[data-flip]')
  // A static view also needs a redraw once the environment is available.
  if(atlas)environment().then(()=>{dirty=true})
  function frame(now){
    if(!box.isConnected||!pole.clientWidth)return
    if(width!==pole.clientWidth||height!==pole.clientHeight){
      width=pole.clientWidth;height=pole.clientHeight;dirty=true
    }
    if(!dirty&&(!auto||now-last<32))return
    const scale=Math.min(2,devicePixelRatio)
    if(auto){rotY+=Math.min(.06,(now-last)/1000)*.32}
    const c=draw(id,variant,rotX,rotY,zoom,Math.round(width*scale),Math.round(height*scale),false,condition,picked,atlas)
    if(c.parentElement!==pole)pole.replaceChildren(c)
    last=now;dirty=false
  }
  btn.onclick=()=>{
    auto=false;rotX=rotX<-.45?.19:-.89;dirty=true
    btn.lastElementChild.textContent=rotX<-.45?'Pohled shora':'Pod kloboukem'
  }
  const rotate=(a,b)=>{rotY+=a;rotX=Math.max(-1.48,Math.min(1.48,rotX+b));auto=false;dirty=true}
  pole.onpointerdown=e=>{drag=[e.clientX,e.clientY];pole.setPointerCapture(e.pointerId);auto=false}
  pole.onpointermove=e=>{
    if(!drag)return
    rotate((drag[0]-e.clientX)*.013,(e.clientY-drag[1])*.011)
    drag=[e.clientX,e.clientY]
  }
  pole.onpointerup=pole.onpointercancel=pole.onlostpointercapture=()=>{drag=null}
  pole.onkeydown=e=>{
    const d={ArrowLeft:[-.22,0],ArrowRight:[.22,0],ArrowDown:[0,-.17],ArrowUp:[0,.17]}[e.key]
    if(d){e.preventDefault();rotate(...d)}
  }
  const scale=delta=>{zoom=Math.min(1.7,Math.max(.7,zoom+delta));dirty=true}
  box.querySelector('[data-plus]').onclick=()=>scale(.13)
  box.querySelector('[data-minus]').onclick=()=>scale(-.13)
  pole.onwheel=e=>{e.preventDefault();scale(-.001*e.deltaY)}
  frame(performance.now())
  return frame
}
