import * as T from './vendor/three.module.min.js'
import {random} from './ecology.js'
import {lighting} from './light.js'
import {resolution as n} from './soil-sampling.js'

// A small cluster of leafy shoots, reused only on the raised velvet.
// The final size is measured in millimetres. A dark folded base separates
// the tufts even under a dense canopy where there is no direct sunlight.
export function mossTips(scene,uniforms,seed){
  const pos=[],colour=[],rnd=random(133)
  for(let i=0;i<8;i++){
    const a=2.4*i,r=Math.sqrt(i)*.0053,x=r*Math.cos(a),z=r*Math.sin(a)
    const h=(.008+.01*rnd())*(1-r*25),warm=rnd()
    const dx=.28*x,dz=.28*z
    for(let j=0;j<5;j++){
      const b=j*2.4+a,w=.0013+rnd()*.001,l=.002+.004*rnd()
      const u=Math.cos(b),v=Math.sin(b),k=1.04-.044*j
      pos.push(x-w*v,-.005,z+w*u,x+w*v,h*.21,z-w*u,x+dx+l*u,h*k,z+dz+l*v)
      for(const light of [.26,.54,k*(.83+.41*rnd())]){
        colour.push((.29+warm*.14)*light,(.425+.083*warm)*light,(.117+.041*warm)*light)
      }
    }
  }
  const blades=new T.Float32BufferAttribute(pos,3),tone=new T.Float32BufferAttribute(colour,3)
  const free=[]
  const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute vec4 root;
      attribute vec3 tone;
      uniform vec2 soilEye;
      varying vec3 col,wp;
      void main(){
        float a=fract(dot(root.xz,vec2(73.281,94.161)))*6.283;
        float c=cos(a),s=sin(a);
        float fade=1.-smoothstep(1.05,1.96,distance(root.xz,soilEye));
        // Thin out complete triangles, keeping each shoot rooted at full size.
        float rank=fract(a+float(gl_VertexID/3)*.618034);
        if(rank>=fade){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 p=position*root.w;
        wp=root.xyz+vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);
        col=tone*(.84+.27*root.w);
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:lighting+`
      varying vec3 col,wp;
      void main(){
        vec3 up=vec3(0.,1.,0.);
        float ao=texture2D(shade,wp.xz/144.+.5).g;
        vec3 lit=lambert(col,up,.84*sunAt(wp,up),sqrt(ao),.21);
        gl_FragColor=vec4(pow(max(vec3(.0),lit),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`
  })
  function create(){
    const geo=new T.InstancedBufferGeometry()
    geo.setAttribute('position',blades)
    geo.setAttribute('tone',tone)
    geo.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(4*n*n),4).setUsage(T.DynamicDrawUsage))
    const mesh=new T.Mesh(geo,mat)
    mesh.matrixAutoUpdate=false;scene.add(mesh)
    return mesh
  }
  // Keep the rooted shoots when a neighbouring tile changes. The terrain
  // bounds include the tips, so Three can also skip patches behind the eye.
  function grow(tile,cover,height){
    const {x,z,m}=tile,mesh=free.pop()||create(),geo=mesh.geometry
    const draw=random(seed^Math.imul(x+256*z,0x6a2dd9)),roots=geo.attributes.root
    let count=0
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=x*n+i,v=z*n+j,green=cover(u,v)
      const chance=draw(),dx=draw(),dz=draw(),size=draw()
      if(green<.14||chance>green*.81)continue
      // Cache the height only from this tile. The next tile may not be
      // resident yet when these shoots first enter the outer fringe.
      const a=x+T.MathUtils.clamp(i+.88*dx-.44,0,n-1)/n
      const b=z+T.MathUtils.clamp(j+.88*dz-.44,0,n-1)/n
      roots.setXYZW(count++,a,height(a,b,true)-.001,b,(.64+.75*size)*(.47+.62*green))
    }
    geo.boundingSphere=m.geometry.boundingSphere
    geo.instanceCount=count
    roots.clearUpdateRanges()
    if(count){roots.addUpdateRange(0,count*4);roots.needsUpdate=true}
    mesh.visible=count>0
    tile.tips=mesh
  }
  function release(tile){
    if(!tile.tips)return
    tile.tips.visible=false
    free.push(tile.tips);tile.tips=null
  }
  return {grow,release}
}
