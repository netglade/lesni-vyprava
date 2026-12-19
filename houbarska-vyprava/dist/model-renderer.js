import * as T from './vendor/three.module.min.js'
const V=(...xyz)=>new T.Vector3(...xyz)
export function studio(lib){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(29,1,.001,100)
  scene.environment=lib.env;scene.environmentIntensity=.34
  function key(color,strength,x,y,z){
    const light=new T.DirectionalLight(color,strength)
    light.position.set(x,y,z);scene.add(light)
  }
  scene.add(new T.HemisphereLight(0xfffbef,0xecdcbf,1.15))
  key(0xfff0db,1.98,-4,6,3);key(0xdce9ff,.83,1,-2,3);key(0xffe6bc,1.48,2,2,-3)
  const target=V(),right=V(),up=V()
  const ctx=renderer.domElement
  function draw(model,canvas,view={},ratio=1){
    const {root,focus,span,size}=model
    const {yaw=model.yaw,angle=model.angle,zoom=1,x=0,y=0,wire=false}=view
    const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio))
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    if(ctx.width<w||ctx.height<h)renderer.setSize(Math.max(w,ctx.width),Math.max(h,ctx.height),false)
    renderer.setViewport(0,0,w,h);renderer.setScissor(0,0,w,h);renderer.setScissorTest(true)
    const aspect=w/h,vertical=Math.max(size.y,Math.max(size.x,size.z)*.69)
    const extent=(root.userData.span?span/Math.min(1,aspect):Math.max(vertical,Math.max(size.x,size.z)/aspect))/zoom
    const distance=2.57*extent*zoom
    eye.zoom=zoom
    eye.aspect=aspect;eye.near=span*.0006;eye.far=distance+span*5;eye.updateProjectionMatrix()
    right.set(Math.cos(yaw),0,-Math.sin(yaw))
    up.set(-Math.sin(yaw)*Math.sin(angle),Math.cos(angle),-Math.cos(yaw)*Math.sin(angle))
    target.copy(focus).addScaledVector(right,x).addScaledVector(up,y)
    eye.position.set(Math.sin(yaw)*Math.cos(angle),Math.sin(angle),Math.cos(yaw)*Math.cos(angle)).multiplyScalar(distance).add(target)
    eye.lookAt(target)
    root.traverseVisible(node=>{
      if(!node.material)return
      for(const m of [node.material].flat()){
        m.wireframe=wire
        // At tree scale the forest's atmospheric haze would obscure the crown.
        if(m.isShaderMaterial&&!m.userData.studio){
          m.fragmentShader=m.fragmentShader.replace('return mix(c,air,mist);','return c;')
            .replace('return light;', 'return .38*light+.10;')
          m.userData.studio=true
        }
      }
    })
    scene.add(root);renderer.render(scene,eye);scene.remove(root)
    const out=canvas.getContext('2d')
    out.clearRect(0,0,w,h)
    out.drawImage(ctx,0,ctx.height-h,w,h,0,0,w,h)
    return {triangles:renderer.info.render.triangles,pixel:extent*1.33/canvas.clientHeight}
  }
  return draw
}
