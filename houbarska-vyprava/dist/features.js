import {soilSampling} from './soil-sampling.js'
import {lighting} from './light.js'
import * as T from './vendor/three.module.min.js'
import {random,area,terrainSurface,pathDist,clearing,radius} from './ecology.js'
import {footprints} from './groundcover.js'
import {leafIndices,leafMask} from './vegetation-lod.js'

// Fallen leaves lie along the local slope. They curl slightly around the midrib.
export function litter(scene,world,uniforms,single=false){
  const rnd=random(world.seed+333),ground=terrainSurface()
  const tones=[0x9a4f20,0xc57827,0xd19631,0xb47c36,0x806025,0xd8ad52,0xab6d32,0xc48e38]
  const mats=(single?[0]:[0,1]).map(low=>new T.ShaderMaterial({
    side:T.DoubleSide,uniforms,defines:{LOW_DETAIL:low},
    vertexShader:`
      ${uniforms.soilMap?soilSampling:''}
      attribute vec3 tone;
      varying vec3 col,wp; varying vec2 st;
      void main(){
        st=uv;col=tone;wp=position;
        ${uniforms.soilMap?'wp.y+=soilLift(wp.xz);':''}
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:lighting+leafMask+`
      varying vec3 col,wp; varying vec2 st;
      void main(){
        float coverage=maskLeaf(wp,8.,20.);
        float x=abs(st.x),y=st.y;
        float age=texture2D(noiseMap,st*.059).r;
        float rough=texture2D(noiseMap,st*.27).r;
        float vein=min(1.,1.-smoothstep(.0,.038,x)+.4*(1.-smoothstep(.0,.099,abs(fract(4.7*y-1.6*x+.24*x*x)-.5))));
        if(rough<.125&&age<.34)discard;
        vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
        if(n.y<0.)n=-n;
        vec3 base=col*(.54+.34*age+.17*rough+.21*vein)*vec3(.83,.84,.72);
        if(forestMonth==9.)base*=vec3(1.18,1.04,.86);
        if(forestMonth==10.)base*=vec3(1.36,1.08,.72);
        if(forestMonth==11.)base*=vec3(1.1,.94,.87);
        float ao=texture2D(shade,wp.xz*(1./144.)+.5).r;
        vec3 c=lambert(base,n,sunAt(wp,n)*.72,ao,.065);
        gl_FragColor=vec4(pow(max(vec3(.0),exposed(c,wp)),vec3(2.2)),coverage);
        #include <colorspace_fragment>
      }`
  }))
  const leaf=[[0,-.8,0],[-.81,-.42,.03],[-1,.2,.11],[0,1,.21],[1,.2,.11],[.78,-.42,.02],[0,0,.03]]
  const n=world.month<9?12000:world.month<=10?80000:125000
  const edge=radius+5,tile=14,extent=single?1:Math.ceil(edge/tile)
  const count=Math.round(n*(tile/82)**2)
  // Keep the first leaves in their October locations. Consume the same
  // random draws for the remaining leaves without building their geometry.
  const settled=world.month===9?Math.round(46000*(tile/82)**2):count
  // Finish a tile before starting the next. The temporary arrays never
  // contain a whole autumn's worth of curled leaves.
  for(let i=-extent;i<extent;i++)for(let j=-extent;j<extent;j++){
    const pos=[],color=[],faces=[],far=[],uv=[]
    for(let k=0;k<count&&(!single||!faces.length);k++){
      const x=(i+rnd())*tile,z=(j+rnd())*tile
      if(x*x+z*z>edge*edge||clearing(x,z)<7.8||pathDist(x,z)<.31&&rnd()<.7)continue
      const type=area(x,z)
      if((type==='smrk'||type==='borovice')&&rnd()<.68)continue
      const a=6.28*rnd(),dx=Math.cos(a),dz=Math.sin(a)
      const l=.021+rnd()*.049,w=l*(.24+.36*rnd()),base=pos.length/3
      const hue=tones[Math.floor(tones.length*rnd())]
      if(k>=settled){
        for(let v=0;v<leaf.length;v++)rnd()
        continue
      }
      for(const [u,v,h] of leaf){
        const X=x+dx*w*u+dz*l*v,Z=z+dz*w*u-dx*l*v
        uv.push(Math.round(u*127),Math.round(v*127))
        pos.push(X,ground(X,Z)+.0035+h*l,Z)
        const value=.73+.26*rnd()+u*.17
        color.push((hue>>16)*value,((hue>>8)&255)*value,(hue&255)*value)
      }
      far.push(base,base+2,base+4,base+2,base+3,base+4)
      for(let v=0;v<6;v++)faces.push(base+v,base+(v+1)%6,base+6)
    }
    if(!pos.length)continue
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('tone',new T.Uint8BufferAttribute(color,3,true))
    g.setAttribute('uv',new T.Int8BufferAttribute(uv,2,true))
    leafIndices(g,faces,single?[]:far)
    const m=new T.Mesh(g,single?mats[0]:mats)
    m.userData.leafSplit=8;m.userData.drawDistance=20;scene.add(m)
    if(single)return
  }
}

export function sticks(world,group,shade,sample,duff){
  const rnd=random(world.seed+932),edge=radius+5,ground=terrainSurface()
  const avoid=footprints()
  for(const f of world.finds)avoid.add(f.x,f.z,.13+f.scale*.09)
  for(const t of world.trees)avoid.add(t.x,t.z,t.r)
  for(const r of world.rocks)avoid.add(r.x,r.z,r.r)
  for(let i=0,n=sample==='branch'?0:Math.round(1660*(edge/40)**2);i<n;i++){
    const x=(rnd()*2-1)*edge,z=(rnd()*2-1)*edge,a=rnd()*6.283
    if(x*x+z*z>edge*edge||pathDist(x,z)<.59||clearing(x,z)<7.4||avoid.near(x,z,.17))continue
    const r=.0028+rnd()**4*.011,l=r*15+.08+rnd()*.31
    const pt=(f,b=0)=>{const u=x+l*f*Math.cos(a+b),v=z+l*f*Math.sin(a+b);return new T.Vector3(u,ground(u,v)+r*(.46+.33*Math.sin(f*Math.PI)),v)}
    const batch=group(x,z).wood,col=[1.11,.92,.78]
    const mid=pt(.54,(rnd()-.5)*.24)
    const first=pt(0),last=pt(1)
    batch.wood(first,mid,r,r*.79,4,col)
    batch.wood(mid,last,r*.79,r*.55,4,col)
    if(r>.007)duff?.addObstacle({x,z,r,key:'stick',chain:[first,mid,last]})
    if(r>.009)batch.wood(mid,pt(.86,.43),r*.5,r*.17,4,col)
    if(sample)return
  }
  // Old windfalls gather near their parent tree. Follow the terrain with
  // the thick branch, letting a few snagged tips project above the moss.
  for(const tree of world.trees){
    if(!sample&&rnd()>.25)continue
    const bearing=rnd()*6.283,d=.8+2.55*rnd()
    const x=tree.x+d*Math.cos(bearing),z=tree.z+d*Math.sin(bearing)
    if(x*x+z*z>edge*edge||clearing(x,z)<7.8)continue
    const r=.014+.022*rnd(),span=.63+1.14*rnd(),twist=(rnd()-.5)*.79
    let a=bearing+4*rnd()-2
    const chain=[new T.Vector3(x,ground(x,z)+r*.54,z)]
    const step=(p,a,d,h)=>{
      const x=p.x+Math.cos(a)*d,z=p.z+Math.sin(a)*d
      return new T.Vector3(x,ground(x,z)+h,z)
    }
    const blocked=p=>pathDist(p.x,p.z)<.55||avoid.near(p.x,p.z,.14)
    for(let i=1;i<=6;i++){
      a+=twist/6+(rnd()-.5)*.33
      const h=r*(.59-.49*i/6)+.012*Math.sin(i*Math.PI/6)
      chain.push(step(chain[i-1],a,span/6,h))
    }
    if(chain.some(blocked))continue
    duff?.addObstacle({x,z,r,key:'stick',chain})
    const batch=group(x,z).wood
    const tone=.79+.26*rnd(),col=[tone*1.04,tone,tone*.92]
    const width=i=>r*(1-.88*i/6)
    let side=rnd()<.5?-1:1
    for(let i=0;i<6;i++){
      const from=chain[i],to=chain[i+1],w=width(i)
      batch.wood(from,to,w,width(i+1),6,col,i*.27,(i+1)*.27,.14)
      shade.shadow(from.x,from.z,.069+2.2*w,.39)
      if(i===0||i===5||rnd()<.21)continue
      side*=-1
      const b=Math.atan2(to.z-from.z,to.x-from.x)+side*(.4+.84*rnd())
      const l=span*(.14+.26*rnd())*(1-.08*i),raised=.008+rnd()**3*.087
      const mid=step(from,b,.49*l,w+.016),end=step(mid,b+.53*rnd()-.265,.51*l,raised)
      if(blocked(mid)||blocked(end))continue
      batch.wood(from,mid,w*.55,w*.32,5,col,0,.42)
      batch.wood(mid,end,w*.32,.0016,4,col,.42,.76)
      const twig=step(mid,b+side*.84,l*.31,.013+raised*.63)
      if(!blocked(twig))batch.wood(mid,twig,w*.19,.0012,4,col,.42,.58)
    }
  }
}
