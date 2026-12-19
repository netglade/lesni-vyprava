import * as T from './vendor/three.module.min.js'
import {random,moisture,elevation,radius,area} from './ecology.js'
import {lighting} from './light.js'

const {cos,sin,PI,floor,min,max}=Math,tau=2*PI
const V=(x,y,z)=>new T.Vector3(x,y,z)
// Radial cross sections from the oldest crust over the growing edge and
// back under the pore surface. Distances are relative to the outward reach.
const profiles={
  hoof:[[0,.87,0x443b32],[.23,.81,0x5e5950],[.44,.69,0x696356],[.51,.58,0x524e48],[.55,.56,0x77746b],[.69,.41,0x797970],[.69,.36,0x4c4943],[.77,.33,0x96948b],[.86,.24,0x70695c],[.90,.17,0x89857d],[.96,.14,0xa69b85],[1,.035,0xb7aa92],[.99,-.036,0xc0ad8e],[.94,-.064,0xa69176],[.69,-.088,0x997e63],[.37,-.093,0x90765b],[0,-.078,0x83684f]],
  belted:[[0,.52,0x30251e],[.24,.49,0x352c28],[.49,.4,0x43332a],[.56,.34,0x312922],[.63,.32,0x572f18],[.72,.26,0x793619],[.79,.215,0x562a14],[.85,.20,0xa5451a],[.92,.133,0xbf6026],[.97,.085,0xd18c45],[1,.026,0xf2dfa8],[.99,-.018,0xf0dda8],[.95,-.041,0xe9d5a5],[.61,-.085,0xd1bb93],[.27,-.071,0xc7ae8b],[0,-.058,0xae9070]],
  birch:[[0,.33,0x8e704f],[.27,.32,0xa58461],[.64,.27,0xb59871],[.82,.21,0xc7ad86],[.91,.16,0xc6aa86],[.98,.09,0xd2bc97],[1,.017,0xead8b8],[.988,-.055,0xf5ebd4],[.943,-.089,0xe6d7b9],[.76,-.11,0xe9dec7],[.49,-.13,0xddd2b9],[0,-.095,0xb39d7c]],
  turkey:[[0,.087,0x44372c],[.28,.071,0x614831],[.39,.06,0x4b4339],[.44,.05,0xac875b],[.50,.057,0x5b4835],[.65,.025,0x594630],[.68,.03,0x968771],[.79,.022,0x514c44],[.87,.024,0x6a695d],[.94,.014,0xa48663],[.966,.018,0xd6c4a4],[1,.016,0xe3d5b6],[1,-.011,0xe0d4b8],[.66,-.018,0xc9bb9e],[.36,-.045,0xafa38c],[0,-.055,0x91806b]]
}
function grow(batch,kind,p,a,size,rnd){
  const [positions,tones,uv,indices,anchors]=batch
  const thin=kind==='turkey',round=kind==='birch',profile=profiles[kind]
  const n=thin?28:52,phase=tau*rnd(),skew=(rnd()-.5)*.24,tilt=(rnd()-.5)*.26
  const width=(.77+.37*rnd())*(thin?1.13:round?.85:1.04),thick=.75+.48*rnd(),value=.81+.21*rnd()
  const frequency=21+21*rnd(),start=positions.length/3,dx=cos(a),dz=sin(a)
  for(let i=0;i<profile.length;i++){
    const [r,h,c]=profile[i],pole=r===0
    for(let j=0;j<(pole?1:n);j++){
      const b=j*tau/n,t=sin(b),u=cos(b)
      const lobes=.056*sin(3*b+phase)+.032*sin(7*b+phase*.75)+.021*cos(5*b-1.42)+.012*sin(13*b+phase)
      const R=r*(1+lobes*(thin?1.87:1.04)+.015*sin(4*b+9*r+phase))
      const offset=round?.38:.255
      const x=offset+R*u*(1-offset)+h*(round?.07:-.19)
      const z=R*t*width*(.87+.13*u)+x*skew
      const y=h*thick+x*tilt+R*(.041*sin(2*b+phase)+.027*cos(5*b-phase)+.013*sin(9*b)+.008*sin(12*b+4*phase))*(thin?1.51:.94)
      anchors.push(p.x,p.y,p.z)
      positions.push(p.x+size*(x*dx-z*dz),p.y+size*y,p.z+size*(x*dz+z*dx))
      const light=value*(.57+.43*min(1,max(0,x*2.35)))*(.96+.05*cos(3*b+phase)*r+.09*rnd())
      tones.push((c>>16)/255*light,((c>>8)&255)/255*light,(c&255)/255*light)
      uv.push(r*frequency+phase+.62*lobes,h<0?-1:kind==='belted'?1:0)
    }
    if(!i)continue
    for(let j=0;j<n;j++){
      const k=(j+1)%n,q=start+1+(i-1)*n
      if(i===1)indices.push(start,q+k,q+j)
      else if(pole)indices.push(q-n+j,q-n+k,q)
      else indices.push(q-n+j,q-n+k,q+j,q-n+k,q+k,q+j)
    }
  }
}

function finish(batch,scene,material){
  const [positions,tones,uv,indices,anchors]=batch
  if(!indices.length)return
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('tone',new T.Float32BufferAttribute(tones,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices);geo.computeVertexNormals()
  geo.setAttribute('anchor',new T.Float32BufferAttribute(anchors,3))
  geo.computeBoundingBox()
  const mesh=new T.Mesh(geo,material)
  mesh.name='Dřevokazné houby';mesh.raycast=()=>{}
  scene.add(mesh)
  return mesh
}
function surface(uniforms){
  const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:`
    varying vec3 wp,N,base;
    varying vec2 band;
    attribute vec3 tone,anchor;
    void main(){
      float weight=1.-smoothstep(14.,21.,distance(cameraPosition,anchor));
      wp=mix(anchor,position,weight);N=normal;base=tone;band=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }
  `,fragmentShader:lighting+`
    varying vec3 wp,N,base;
    varying vec2 band;
    void main(){
      vec3 n=normalize(N);
      vec2 p=wp.xz+wp.y*vec2(.21,1.36);
      vec2 side=vec2(wp.x+wp.z*.43,wp.y-wp.z*.11);
      float micro=.48*noise2(p*534.)+.52*noise2(side*692.)-.5;
      float rough=.43*noise2(p*102.)+.57*noise2(side*147.)-.5;
      float rings=sin(band.x*2.7+rough*1.35+noise2(p*45.)*2.);
      float pores=step(band.y,-.35);
      float contrast=1.-smoothstep(.65,3.,fwidth(band.x));
      float weathering=mix(.81,1.08,smoothstep(.15,.83,noise2(side*24.)*.57+noise2(p*19.)*.43));
      vec3 crust=base*(1.+rough*.32+micro*.34+.10*rings*contrast*(1.-pores))*weathering;
      crust*=1.-pores*smoothstep(.22,.38,micro)*.48;
      n=normalize(n+vec3(micro,rough,-micro)*.16);
      float sun=sunAt(wp,n);
      vec3 c=lambert(crust,n,sun,.93,.025);
      c+=vec3(.29,.21,.115)*sun*max(0.,band.y)*pow(max(0.,dot(n,normalize(sunVector+normalize(cameraPosition-wp)))),19.);
      gl_FragColor=vec4(pow(max(vec3(.0),exposed(c,wp)),vec3(2.2)),1.);
      #include <colorspace_fragment>
    }`})
  material.userData.sunCaster='SOLID'
  return material
}

// Trace the actual bark triangles. Each tier has its own attachment and
// stays level under gravity, even on a leaning trunk or a sloping log.
function barkPoint(t,rings,y,a){
  const ray=new T.Ray(V(t.x+cos(a)*1.6,y,t.z+sin(a)*1.6),V(-cos(a),0,-sin(a)))
  const hit=V()
  for(let i=1;i<rings.length;i++){
    const prev=rings[i-1],row=rings[i]
    if(row[0].y<y-.19||prev[0].y>y+.19)continue
    for(let j=0;j<row.length;j++){
      const k=(j+1)%row.length
      if(ray.intersectTriangle(prev[j],row[j],prev[k],true,hit)||ray.intersectTriangle(row[j],row[k],prev[k],true,hit))return hit
    }
  }
}
export function bracketStudy(kind,seed,count,uniforms){
  const batch=[[],[],[],[],[]],rnd=random(seed),group=new T.Group()
  for(let i=0;i<count;i++){
    const thin=kind==='turkey'
    const p=V(thin&&i?(i%3-1)*.067:0,i*(thin?.025:.112),0)
    grow(batch,kind,p,PI/2+(i?rnd()-.5:0),(thin?.076:.155)*(.77+.35*rnd()),rnd)
  }
  finish(batch,group,surface(uniforms))
  return group
}

export function brackets(seed){
  const patches=new Map(),sites=[],contacts=[]
  // Copy the few actual bark triangles beneath a shelf for a contact shadow.
  // Projecting a planar card here would leave a dark rectangle on bends.
  function contact(rings,p,a,size){
    const U=V(-sin(a),0,cos(a)),D=V(cos(a),0,sin(a))
    const local=pt=>{
      const delta=pt.clone().sub(p)
      return [delta.dot(U)/size,(delta.y+.055*size)/size,delta.dot(D)/size]
    }
    for(let i=1;i<rings.length;i++){
      const lo=rings[i-1],hi=rings[i]
      if(hi[0].y<p.y-1.6*size-.22||lo[0].y>p.y+size+.22)continue
      for(let j=0;j<lo.length;j++){
        const k=(j+1)%lo.length,pts=[lo[j],hi[j],lo[k],hi[k]]
        const xyz=pts.map(local)
        if(xyz.every(v=>v[0]>1.45)||xyz.every(v=>v[0]<-1.45)||xyz.every(v=>v[2]<-1.2))continue
        for(const n of [0,1,2,1,3,2])contacts.push(...pts[n].toArray(),...xyz[n])
      }
    }
  }
  function shelf(kind,host,p,a,r,rnd){
    if(!p||p.y<elevation(p.x,p.z)+.058)return
    const key=floor(p.x/12)+100*floor(p.z/12)
    if(!patches.has(key))patches.set(key,[[],[],[],[],[]])
    grow(patches.get(key),kind,p,a,r,rnd)
    sites.push({kind,host,p,a,r})
  }
  return {
    sites,
    onTree(t,rings){
      const {x,z,type,r,h,index}=t
      if(r<.165||h<9||x*x+z*z>(radius+4)**2)return
      const rnd=random(seed^Math.imul(index+5,0x6af1319))
      const odds={smrk:.057,borovice:.025,buk:.18,briza:.24,dub:.076}[type]
      if(rnd()>odds*(.51+moisture(x,z)))return
      const kind=type==='briza'&&rnd()<.7?'birch':type==='smrk'||type==='borovice'?'belted':'hoof'
      const a=rnd()*tau,count=1+floor(3.55*rnd()**1.59)
      let y=t.y+.45+2.42*rnd()**1.46,dir=a
      for(let j=0;j<count;j++){
        const size=min(r*.65,.084+.151*rnd())*(j?.59+.49*rnd():1)
        const p=barkPoint(t,rings,y,dir)
        shelf(kind,type,p,dir,size,rnd)
        if(p)contact(rings,p,dir,size)
        dir+=.94*(rnd()-.5);y+=.06+size*(.84+.99*rnd())
      }
    },
    onWood(hosts){
      const probe=new T.MeshBasicMaterial({side:T.DoubleSide}),ray=new T.Raycaster()
      for(const {key,x,z,geometry,mat,s} of hosts){
        const rnd=random(seed^Math.round(x*7883+z*44289))
        const type=key==='oldoak'?'dub':area(x,z)
        const log=key==='timber'||key==='fallen'
        if(rnd()>(log?.30:.19)*(.55+moisture(x,z)))continue
        const kind=['dub','buk','briza'].includes(type)?'turkey':'belted'
        const m=new T.Mesh(geometry,probe);m.matrixWorld.copy(mat)
        const dir=log?(rnd()<.5?1:-1)*PI/2:rnd()*tau
        const offset=log?(rnd()-.5)*1.54:0,levels=kind==='turkey'?3+floor(8*rnd()):1+floor(2.7*rnd())
        for(let i=0;i<levels;i++){
          const a=dir+(log?.12:.49)*(rnd()-.5)
          const b=log?offset+.069*(i%4-1.5):0
          const y=(key==='timber'?.31:key==='fallen'?.135:key==='stump'?.115:.17)+.041*(floor(i/4)-.5)+.058*(rnd()-.5)
          const from=V(b+cos(a)*1.4,y,sin(a)*1.4).applyMatrix4(mat)
          const inward=V(-cos(a),0,-sin(a)).transformDirection(mat)
          ray.set(from,inward);ray.far=1.48*s
          const hit=ray.intersectObject(m,false)[0]
          if(!hit)continue
          const dirWorld=Math.atan2(-inward.z,-inward.x)
          shelf(kind,key,hit.point,dirWorld+(rnd()-.5)*.48,(kind==='turkey'?.042+.058*rnd():.058+.071*rnd())*min(1,s*1.3),rnd)
        }
      }
      probe.dispose()
    },
    mesh(scene,uniforms){
      const mat=surface(uniforms)
      const result=Array.from(patches.values(),b=>finish(b,scene,mat))
      if(contacts.length){
        const g=new T.BufferGeometry(),data=new T.InterleavedBuffer(new Float32Array(contacts),6)
        g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
        g.setAttribute('delta',new T.InterleavedBufferAttribute(data,3,3))
        const ao=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
          vertexShader:`
            attribute vec3 delta;
            varying vec3 v;varying float near;
            void main(){
              near=1.-smoothstep(8.,14.,distance(position,cameraPosition));
              v=delta;
              gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
            }`,fragmentShader:`
            varying vec3 v;varying float near;
            void main(){
              float r=length(v*vec3(.75,v.y<0.?1.12:2.5,1.04));
              gl_FragColor=vec4(.002,.001,.0005,.72*near*(1.-smoothstep(.0,1.,r)));
            }`})
        const shadow=new T.Mesh(g,ao)
        shadow.raycast=()=>{}
        scene.add(shadow)
        contacts.length=0
      }
      patches.clear()
      return result
    }
  }
}
