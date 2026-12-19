import * as T from './vendor/three.module.min.js'
import {random,terrainSurface,pathDist,area} from './ecology.js'
import {footprints} from './groundcover.js'
import {litterAtPoint,litterCells,cellSize} from './litter-field.js'
import {lighting,noise} from './light.js'

const {sin,cos,PI,floor,max,min}=Math,tau=2*PI
const sites=[[-5.3,18.2],[21,25.9],[32.52,14.71]]
const wood=[0x554331,0x71503a,0x594431,0x694331,0x574438]
const needles=[0x7d733c,0x6a612f,0x81713f,0x5e572e,0x976633,0x67512a]
const bracts=[0x845230,0x856044,0x735036,0x7e5437,0x67472d]
export function debris(scene,world,uniforms){
  const ground=terrainSurface(),avoid=footprints(),taken=footprints()
  for(const t of world.trees)avoid.add(t.x,t.z,t.r*1.16)
  for(const r of world.rocks)avoid.add(r.x,r.z,r.r)
  for(const f of world.finds)avoid.add(f.x,f.z,.21+.087*f.scale)
  const pos=[],rgb=[],idx=[],sp=[],sc=[],si=[]
  let rnd=random(world.seed^0x9f4b)
  const pick=a=>a[floor(a.length*rnd())]
  function point(x,z,h,col,b){
    rgb.push(min(255,(col>>16)*b),min(255,((col>>8)&255)*b),min(255,(col&255)*b))
    return pos.push(x,ground(x,z)+h,z)/3-1
  }
  function quad(a,b,c,d){idx.push(a,b,d,b,c,d)}
  function shadeRow(x,z,dx,dz,w,opacity,connect){
    for(let j=-1;j<=1;j++){
      const p=x-dz*w*j,q=z+dx*w*j,k=sc.length
      sp.push(p,ground(p,q)+.00125,q)
      sc.push(j===0?opacity:0)
      if(connect&&j>-1)si.push(k-4,k-3,k,k-4,k,k-1)
    }
  }
  // Drop a feathered footprint onto the actual triangular heightfield.
  function shade(x,z,a,l,w,opacity){
    const dx=cos(a),dz=sin(a)
    for(let i=0;i<7;i++){
      const t=i/6,u=l*(t-.5),f=sin(PI*t)**.44
      for(let j=-2;j<=2;j++){
        const d=w*j*.5,p=x+dx*u-dz*d,q=z+dz*u+dx*d,k=sc.length
        sp.push(p,ground(p,q)+.00115,q)
        sc.push(opacity*f*(j===0?1:Math.abs(j)===1?.46:0))
        if(i&&j>-2)si.push(k-6,k-5,k,k-6,k,k-1)
      }
    }
  }
  function cone(x,z,a,pine){
    const l=pine?.04+.02*rnd():.09+.04*rnd(),r=pine?l*(.3+.06*rnd()):l*(.143+.027*rnd())
    const dx=cos(a),dz=sin(a),hue=pick(bracts),roll=tau*rnd(),bend=r*(rnd()-.5)*.51
    function surface(t,p,radius,col,k){
      const u=(t-.47)*l,v=radius*cos(p)+bend*sin(t*PI)
      return point(x+u*dx-v*dz,z+u*dz+v*dx,r*(1.015-.23*t)+radius*sin(p),col,k*(.79+.22*sin(p)))
    }
    const profile=t=>r*max(0,sin(PI*t))**(pine?.58:.46)*(1.18-.53*t)
    shade(x,z,a,l*1.28,r*1.73,.72)
    // A shadowed spindle stays visible in the narrow gaps between scales.
    for(let i=0;i<=10;i++)for(let j=0;j<10;j++){
      const t=i/10,k=surface(t,j*tau/10,profile(t)*.77,0x432818,.83)
      if(i){const n=j===9?k-9:k+1;quad(k-10,n-10,n,k)}
    }
    // Successive scales spiral around the axis. The free edge is thin,
    // round and swept forward on spruce, with a raised shield on Scots pine.
    const count=pine?46:97
    for(let i=0;i<count;i++){
      const t=.023+.944*i/count,p=roll+2.399963*i+.09*rnd(),b=.84+.26*rnd()
      const width=(pine?.61:.475)*(.88+.21*rnd()),len=(pine?.235:.159)*(.9+.21*rnd())
      const flare=(pine?.13:.052)*rnd()
      for(let m=0;m<4;m++)for(let j=-1;j<=1;j++){
        const e=m/3,s=Math.abs(j),y=min(.998,max(.002,t+len*(e-.69-.14*s*e*e)))
        const v=p+j*width*(.49+.67*sin(e*2.35))+.025*rnd()
        const ridge=(1-s)*(pine&&m===2?.22:.052)
        const rad=profile(y)*(.68+.36*e+flare*e+ridge-.046*s)
        const k=surface(y,v,rad,hue,b*(.43+.75*e+.14*ridge-.075*s))
        if(m&&j>-1)quad(k-4,k-3,k,k-1)
      }
    }
  }
  function spray(x,z,a,l,pine){
    const hue=pick(wood),olive=pick(needles)
    function sprig(x,z,h,a,l,w,depth){
      const n=depth===0?8:depth===1?5:3,N=depth?4:6
      const curl=(rnd()-.5)*1.31,rise=l*(.027+.1*rnd()),end=w*.54+rnd()**3*l*.137
      const stub=depth&&rnd()<.34,dry=rnd()<.35
      const forks=[]
      for(let i=0;i<=n;i++){
        const t=i/n,b=a+t*curl+(rnd()-.5)*.19,dx=cos(b),dz=sin(b)
        const y=max(.00065,h*(1-t)+t*end+rise*sin(PI*t)*(.73+.32*rnd()))
        const r=w*(1-(stub?.39:.82)*t)*(.88+.21*rnd())
        if(i){x+=dx*l/n;z+=dz*l/n}
        if(depth<2)shadeRow(x,z,dx,dz,.003+r*2.3,.52/(1+y*36),i>0)
        const start=pos.length/3
        for(let j=0;j<N;j++){
          const p=j*tau/N+.24,v=r*cos(p),u=i===0?(rnd()-.5)*w*1.42:0
          const k=point(x-v*dz+u*dx,z+v*dx+u*dz,y+r*sin(p),hue,.77+.28*sin(p)+.21*rnd())
          if(i){const q=start+(j+1)%N;quad(k-N,q-N,q,k)}
        }
        if(!i||i===n){
          const k=point(x,z,y,0xb18a5a,.95)
          for(let j=0;j<N;j++)idx.push(k,start+j,start+(j+1)%N)
        }
        if(!i)continue
        if(depth<2&&!stub&&i<n&&rnd()<(depth?.36:.69)){
          const side=(i%2?1:-1)*(rnd()<.15?-1:1)
          forks.push([x,z,y,b+side*(.42+.73*rnd()),l*(.2+.33*rnd())*(1-.46*t),r*.62,depth+1])
        }
        if(stub||!depth||dry&&rnd()<.7)continue
        const cnt=floor((pine?2:5)*rnd())
        for(let j=0;j<cnt;j++){
          const c=b+(j%2?1:-1)*(.51+1.04*rnd()),u=-l/n*rnd(),len=pine?.022+.022*rnd():.008+.012*rnd()
          const px=x+u*dx,pz=z+u*dz,py=y+.68*r,hue=rnd()<.72?olive:pick(needles)
          const k=point(px-.00055*sin(c),pz+.00055*cos(c),py,hue,.74)
          point(px+.00055*sin(c),pz-.00055*cos(c),py+.00024,hue,.9)
          point(px+len*cos(c),pz+len*sin(c),max(.0008,py+len*(rnd()-.36)),hue,1.21)
          idx.push(k,k+1,k+2)
        }
      }
      for(const args of forks)sprig(...args)
    }
    sprig(x-.43*l*cos(a),z-.43*l*sin(a),.0025,a,l,.0027+l*.008,0)
  }
  function flake(x,z,a,l){
    const w=l*(.085+.18*rnd()),dx=cos(a),dz=sin(a),hue=pick(wood),phase=rnd()*tau
    shade(x,z,a,l*1.19,w*1.72,.52)
    const cut=[0,0,0,0,0,0,0].map(()=>l*(rnd()-.5)*.26)
    for(let i=0;i<=5;i++)for(let j=0;j<=6;j++){
      const t=i/5,v=j/3-1,d=w*(v*(.83+.28*rnd())+.23*sin(4*t+phase))
      const u=(t-.49)*l+cut[j]*(1-2*t),split=j===2||j===5
      const y=.0006+w*(.36*(1-v*v)+.19*sin(t*PI)+(split?-.155:.08*rnd()))
      const k=point(x+dx*u-dz*d,z+dz*u+dx*d,y,hue,(split?.46:.87)+.28*rnd()+(i===5?.26:0))
      if(i&&j)quad(k-8,k-7,k,k-1)
    }
  }
  const place=(kind,x,z,a,pine)=>{
    const l=kind===0?.12+.25*rnd():kind===1?.027+.063*rnd():pine?.06:.13
    const r=l*.6
    if(pathDist(x,z)<.68+r||avoid.near(x,z,r)||taken.near(x,z,r*.73))return
    taken.add(x,z,r*.8)
    if(kind===0)spray(x,z,a,l,pine)
    else if(kind===1)flake(x,z,a,l)
    else cone(x,z,a,pine)
  }
  // Preview specimens in the two close-ups. The regular population below
  // has independent per-cell seeds and can be streamed without these.
  for(const args of [[2,-6.41,17.846,-.591,false],[0,-6.16,18.016,2.1,false],[1,-6.063,17.823,.93,false],[2,-6.02,19.24,-.63,false],[0,-5.84,19.08,.38,false],[1,-6.19,19.34,1.7,false],
    [2,-6.02,17.26,1.23,false],[0,-5.68,17.37,2.52,false],[2,32.52,14.71,1.73,true],[0,32.62,14.5,.31,true]])place(...args)
  const load=[0,0,0],s=cellSize
  for(const [key,cell] of litterCells(world.trees)){
    if(!cell.trees.length)continue
    if(!sites.some(([x,z])=>Math.hypot(cell.x+s*.5-x,cell.z+s*.5-z)<6.5+.71*s))continue
    const draw=random(world.seed^Math.imul(key,0x93a895d)^0xb7e6)
    for(let i=0;i<s*s*5;i++){
      const x=cell.x+s*draw(),z=cell.z+s*draw(),a=tau*draw(),v=draw()
      const [,fir,pin]=litterAtPoint(cell.trees,x,z,load)
      const strength=max(fir,pin),stand=area(x,z)
      if(draw()>(.12+.87*strength)*(.42+noise(x*1.73,z*1.73)))continue
      const pine=strength>.03?draw()*(fir+pin)<pin:stand==='borovice'
      rnd=random(world.seed^Math.imul(key,0x2d531)^Math.imul(i,0x41c64e6d))
      place(v<.29?0:v<.918?1:2,x,z,a,pine)
    }
  }
  const group=new T.Group()
  function mesh(shadow){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(shadow?sp:pos,3))
    g.setAttribute('tint',shadow?new T.Float32BufferAttribute(sc,1):new T.Uint8BufferAttribute(rgb,3,true))
    g.setIndex(shadow?si:idx)
    const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,transparent:shadow,depthWrite:!shadow,
      vertexShader:`
        uniform float proposal;
        attribute ${shadow?'float':'vec3'} tint;
        varying vec3 wp,col;
        void main(){
          if(abs(proposal-3.)>.25){gl_Position=vec4(2.,2.,2.,1.);return;}
          wp=position;col=vec3(tint);
          gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
        }`,
      fragmentShader:shadow?`
        varying vec3 wp,col;
        void main(){gl_FragColor=vec4(.047,.031,.019,col.r);}
      `:lighting+`
        varying vec3 wp,col;
        void main(){
          vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
          float ao=texture2D(shade,wp.xz/144.+.5).r;
          vec3 base=col*(.76+.35*noise2(wp.xz*394.+wp.y*72.)+.14*noise2(wp.xz*112.));
          vec3 c=lambert(base,n,.78*sunAt(wp,n),.27+.66*sqrt(ao),.07);
          gl_FragColor=vec4(pow(max(vec3(0.),exposed(c,wp)),vec3(2.2)),1.);
          #include <colorspace_fragment>
        }`})
    mat.forceSinglePass=true
    group.add(new T.Mesh(g,mat))
  }
  mesh(false);mesh(true);group.visible=false;scene.add(group)
  // Match the live streamer's interface while keeping the original staged
  // specimens fixed for all seven views. Only C needs their draw calls.
  return {
    move(){group.visible=uniforms.proposal.value===3},
    dispose(){
      scene.remove(group)
      for(const obj of group.children){obj.geometry.dispose();obj.material.dispose()}
    }
  }
}
