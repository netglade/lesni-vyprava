import * as T from './vendor/three.module.min.js'
import {random} from './ecology.js'
import {lighting} from './light.js'

const {sin,cos,min,max,floor,PI}=Math,tau=PI*2
const up=new T.Vector3(0,1,0),V=(x,y,z)=>new T.Vector3(x,y,z)

// Patch coordinates are in radii, with +Y pointing away from the bark.
// The scalloped margin curls under the surface of a rounded root. Several
// partly merged hummocks break up the profile seen at a grazing angle.
function cushion(rnd){
  const pos=[],faces=[],tone=[],edge=[],rings=10,sectors=29
  const phase=tau*rnd(),width=.68+.24*rnd(),lobes=[]
  for(let i=0;i<10;i++){
    const a=phase+i*2.39996,r=.74*Math.sqrt(rnd())
    lobes.push([r*cos(a),r*sin(a),.068+.122*rnd(),9+21*rnd()])
  }
  const index=(i,j)=>i===0?0:1+(i-1)*sectors+j%sectors
  for(let i=0;i<=rings;i++)for(let j=0;j<(i?sectors:1);j++){
    const u=i/rings,a=tau*j/sectors
    const radius=u*(.98+.136*sin(3*a+phase)+.098*sin(7*a-phase)+.084*cos(5*a+phase)+.055*sin(11*a))
    const x=radius*cos(a),z=radius*sin(a)
    let tuft=0
    for(const [X,Z,h,k] of lobes)tuft+=h*Math.exp(-k*((x-X)**2+(z-Z)**2))
    const h=.043+.142*tuft/(.33+tuft)+.018*sin(15*x+phase)*cos(13*z)+.021*(rnd()-.5)
    const y=h*(1-.68*u*u)-.022*u*u-.186*u**9
    pos.push(x,y,z*width);edge.push(u)
    const value=(.89+.19*rnd())*(.92+.11*min(1,max(0,y*9)))
    tone.push(value,value,value)
    if(i){
      const a=index(i-1,j),b=index(i,j),c=index(i,j+1),d=index(i-1,j+1)
      faces.push(a,c,b)
      if(i>1)faces.push(a,d,c)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('tone',new T.Float32BufferAttribute(tone,3))
  geo.setAttribute('edge',new T.Float32BufferAttribute(edge,1))
  geo.setIndex(faces);geo.computeVertexNormals()
  // Interpolate on the drawn triangles, including where the mat folds over
  // a rim. A shoot and its base stay together throughout the distance fade.
  function sample(u,v){
    const U=u*rings,W=v*sectors,i=floor(U),j=floor(W),x=U-i,z=W-j
    const a=index(i,j),b=x>z?index(i+1,j):index(i,j+1),c=index(i+1,j+1)
    function blend(attr){
      const read=k=>V().fromBufferAttribute(attr,k)
      return read(a).multiplyScalar(1-max(x,z)).addScaledVector(read(b),Math.abs(x-z)).addScaledVector(read(c),min(x,z))
    }
    const p=blend(geo.attributes.position),n=blend(geo.attributes.normal).normalize()
    return {p,n}
  }
  return {geo,sample}
}

// The close layer contains small, solid leaf rosettes, scattered scanned
// moss shoots, and a few raised capsules with curved reddish setae.
function growth(rnd,sample,sprigs){
  const pos=[],normal=[],tone=[],anchor=[],uv=[],trait=[],faces=[]
  let foot,N,rank
  function vertex(p,r,g,b,kind=0,u=0,v=0){
    pos.push(p.x,p.y,p.z);normal.push(N.x,N.y,N.z)
    anchor.push(foot.x,foot.y,foot.z);tone.push(r,g,b)
    uv.push(u,v);trait.push(kind,rank)
    return pos.length/3-1
  }
  const frame=new T.Quaternion(),twist=new T.Quaternion()
  function place(u,v){
    const patch=sample(u,v)
    foot=patch.p;N=patch.n
    frame.setFromUnitVectors(up,N).multiply(twist.setFromAxisAngle(up,rnd()*tau))
    rank=rnd()
  }
  const at=(x,y,z)=>V(x,y,z).applyQuaternion(frame).add(foot)
  for(let i=0;i<328;i++){
    const radius=.918*Math.sqrt((i+.5)/328)
    place(radius,(i*.618034+.018*rnd())%1)
    const h=(.026+.067*rnd())*(1-.49*radius),green=.89+.29*rnd()
    if(sprigs?.length&&i%7===0){
      const src=sprigs[floor(rnd()*sprigs.length)].near,base=pos.length/3
      const {position,uv}=src.attributes,scale=h*1.52/max(.007,src.boundingBox.max.y)
      for(let j=0;j<position.count;j++){
        const p=at(scale*position.getX(j),scale*position.getY(j)-.009,scale*position.getZ(j))
        vertex(p,green,green,green,1,uv.getX(j),uv.getY(j))
      }
      for(const k of src.index.array)faces.push(base+k)
      continue
    }
    const lean=h*(rnd()-.5)*.8,w=.014+.01*rnd()
    const base=vertex(at(0,-.009,0),.238,.264,.098)
    const head=vertex(at(lean,h,.009),.39*green,.505*green,.165*green)
    for(let j=0;j<4;j++){
      const a=j*2.39996,dx=cos(a),dz=sin(a)
      const shoulder=vertex(at(lean*.53+dx*w,.51*h,dz*w),.22*green,.305*green,.088*green)
      const tip=vertex(at(lean+dx*w*1.86,h*(.71+.56*rnd()),dz*w*1.86),.334*green,.431*green,.114*green)
      const edge=vertex(at(lean*.48-dz*w*.63,.42*h,dx*w*.63),.18*green,.268*green,.075*green)
      faces.push(base,shoulder,edge,shoulder,tip,edge,shoulder,head,edge)
    }
  }
  // An uneven group, not a regular crown of fruiting stems. The per-instance
  // seed in the shader limits these to occasional, well-established patches.
  const a=rnd()
  for(let j=0;j<4;j++){
    place(.26+.27*rnd(),(a+.13*rnd())%1)
    rank=j*.16
    const h=.129+.18*rnd(),lean=.034+.064*rnd(),phase=tau*rnd()
    let last
    function ring(x,y,r,tilt,c){
      const first=pos.length/3
      for(let k=0;k<5;k++){
        const angle=tau*k/5,d=r*cos(angle),v=.84+.16*cos(angle+phase)
        const p=at(x+d*cos(tilt),y-d*sin(tilt),r*sin(angle))
        vertex(p,c[0]*v,c[1]*v,c[2]*v,2)
        if(last!==undefined){
          const n=(k+1)%5
          faces.push(last+k,first+k,first+n,last+k,first+n,last+n)
        }
      }
      last=first
    }
    for(let k=0;k<5;k++){
      const t=k*.25
      ring(lean*t*t,h*t-.006,.0037-.0015*t,t*.64,[.39,.215,.081])
    }
    for(const [d,r,c] of [[0,.004,[.34,.206,.076]],[.012,.013,[.5,.31,.095]],[.033,.013,[.52,.343,.142]],[.044,.009,[.35,.203,.074]],[.053,0,[.51,.324,.12]]]){
      ring(lean+d*.82,h-.006+d*.57,r,.96,c)
    }
  }
  const geo=new T.BufferGeometry()
  for(const [name,data,size] of [['position',pos,3],['normal',normal,3],['anchor',anchor,3],['tone',tone,3],['uv',uv,2],['trait',trait,2]]){
    geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
  }
  geo.setIndex(faces)
  return geo
}

function surface(uniforms,maps,shoots){
  return new T.ShaderMaterial({
    // Depth comes from the bark, a few millimetres beneath the translucent
    // margin. Opaque shoots still mask each other and keep their silhouettes.
    side:shoots?T.DoubleSide:T.FrontSide,transparent:!shoots,depthWrite:shoots,
    defines:shoots?{SHOOTS:1}:{},
    uniforms:{...uniforms,sprigMap:{value:maps?.sprigs??null},sprigAlpha:{value:maps?.['sprigs-a']??null}},
    vertexShader:`
      attribute vec3 tone;
      varying vec3 wp,N,pigment;
      varying vec2 tex;
      #ifdef SHOOTS
        attribute vec3 anchor;
        attribute vec2 trait;
        varying float kind;
      #else
        attribute float edge;
        varying float fringe;
      #endif
      void main(){
        vec3 root=instanceMatrix[3].xyz;
        mat3 frame=mat3(instanceMatrix);
        float dist=distance(root.xz,cameraPosition.xz);
        float amount=instanceColor.r,bend=instanceColor.g,seed=instanceColor.b;
        float warm=fract(seed*8.371);
        vec3 p=position;
        vec3 axis=normalize(frame[1]);
        float span=length(frame[2]);
        float crossRib;
        #ifdef SHOOTS
          float reach=clamp(1.42+32.*span,2.38,4.95);
          float fade=1.-smoothstep(.64*reach,reach,dist);
          kind=trait.x;
          float live=kind>1.5 ? step(.81+.27*trait.y,seed)*step(.35,amount)
                              : step(trait.y,.23+.77*amount);
          p=mix(anchor,p,fade*live);
          crossRib=anchor.z;
          tex=uv;
        #else
          float scale=length(frame[0]);
          tex=position.xz*scale*2.35+root.xz*.61+root.y*.23;
          fringe=edge;
          float reach=clamp(4.2+56.*span,5.6,10.);
          p*=1.-smoothstep(.71*reach,reach,dist);
          crossRib=p.z;
        #endif
        // Warp both the carpet and each shoot's attachment along the same
        // cross-section sampled from the underlying rib of wood.
        float slope=sign(crossRib)*bend;
        float drop=span*abs(crossRib)*(bend+.11*abs(crossRib));
        wp=root+frame*p-axis*drop;
        #ifdef SHOOTS
          // Setae on upright bark still curve upwards under gravity.
          if(kind>1.5)wp.y+=length(frame*(p-anchor))*.36;
        #endif
        vec3 side=normalize(frame[2]);
        vec3 upright=normalize(axis+side*slope);
        N=normalize(mix(upright,normalize(frame*normal+side*slope*length(frame[1])),.47)+vec3(0.,.16,0.));
        pigment=tone*vec3(.96+.12*warm,1.02-.055*warm,1.-.10*warm)*(.96+.10*seed);
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:lighting+`
      uniform sampler2D moss,sprigMap,sprigAlpha;
      varying vec3 wp,N,pigment;
      varying vec2 tex;
      #ifdef SHOOTS
        varying float kind;
      #else
        varying float fringe;
      #endif
      void main(){
        vec3 n=normalize(N),color=pigment;
        float scatter=.16,coverage=1.;
        #ifdef SHOOTS
          if(kind>.5&&kind<1.5){
            if(texture2D(sprigAlpha,tex).r<.46)discard;
            vec3 leaf=texture2D(sprigMap,tex).rgb;
            color*=mix(vec3(.326,.403,.126),leaf,.54);
          }
          if(kind<1.5)color=mix(color,vec3(.34,.394,.153),.29);
          scatter=.31;
        #else
          vec3 nap=texture2D(moss,tex).rgb;
          float fleck=texture2D(noiseMap,tex*.86).r-.5;
          float coarse=texture2D(noiseMap,tex*.217).r-.5;
          vec3 olive=nap*vec3(.94,1.01,.82)+vec3(.072,.086,.029);
          color*=mix(vec3(.337,.396,.142),olive,.73)*(1.+.22*fleck+.15*coarse);
          coverage=.95*(1.-smoothstep(.21,.91,fringe+.19*coarse+.11*fleck));
          if(coverage<.012)discard;
          n=normalize(n+vec3(fleck,coarse,-fleck)*.22);
        #endif
        float ao=texture2D(shade,wp.xz*(1./144.)+.5).r;
        vec3 c=lambert(color,n,.79*sunAt(wp,n),.82+.18*sqrt(ao),scatter);
        gl_FragColor=vec4(pow(max(vec3(.0),exposed(c,wp)),vec3(2.2)),coverage);
        #include <colorspace_fragment>
      }`
  })
}

// Matching an attachment to the loaded wood requires no ray casts. Both
// meshes contain the same world-space vertex, quantised to millimetres.
const mm=v=>Math.round(Math.fround(v)*1000)
const vertexKey=(x,y,z)=>mm(x)+262144*mm(z)+68719476736*mm(y)
function fitBark(scene,pending){
  const n=V(),a=V(),b=V(),side=V(),along=V(),origin=V(),scale=V()
  for(const node of scene.children){
    const attrs=node.geometry?.attributes,info=attrs?.barkInfo
    if(!info)continue
    const pos=attrs.position
    for(let i=1;i<pos.count-1;i++){
      if(info.getY(i)<.1||info.getZ(i)>.6)continue
      const key=vertexKey(pos.getX(i),pos.getY(i),pos.getZ(i))
      const entry=pending.get(key)
      if(!entry)continue
      const {matrix,color}=entry
      origin.setFromMatrixPosition(matrix)
      n.setFromMatrixColumn(matrix,1).normalize()
      a.fromBufferAttribute(pos,i-1).sub(origin)
      b.fromBufferAttribute(pos,i+1).sub(origin)
      side.subVectors(b,a)
      side.addScaledVector(n,-side.dot(n))
      const span=side.length()
      if(span<.001)continue
      // An attachment lies on the crest, between its two shoulders.
      // Let the carpet follow that ridge, including where it turns uphill.
      const root=info.itemSize>3&&info.getW(i)>0
      color.g=min(.98,max(.015,-(a.dot(n)+b.dot(n))/span))
      side.multiplyScalar((color.b<.5?-1:1)/span)
      along.crossVectors(n,side)
      scale.setFromMatrixScale(matrix)
      scale.x=min(.21,scale.x*(root?1.52+.5*color.b:1.04+.42*color.b))
      scale.y*=root?.88:.69
      scale.z*=root?1.03:.78
      matrix.makeBasis(along,n,side).scale(scale).setPosition(origin)
      pending.delete(key)
      if(!pending.size)return
    }
  }
  pending.clear()
}

// Store only attachment points for the whole forest. Three paired templates
// are shared across all trees, with separate visible lists for the fine layer.
export function mossBeds(scene,uniforms,library,seed){
  const rnd=random(seed^0x15c20d),shape=random(seed^0x7347c9),cells=new Map()
  const maps=library?.maps,sprigs=maps?.sprigs&&maps['sprigs-a']?library.models?.sprigs:null
  const mats=[surface(uniforms,maps,false),surface(uniforms,maps,true)]
  const batches=[]
  for(let i=0;i<3;i++){
    const {geo,sample}=cushion(shape)
    batches.push({geo,list:[]},{geo:growth(shape,sample,sprigs),list:[]})
  }
  const cell=x=>floor(x/4),pending=new Map()
  let X=Infinity,Z=Infinity,yaw=Infinity
  function add(p,normal,size,amount){
    if(!(size>0&&amount>0))return
    const density=min(amount,1),k=cell(p.x)+256*cell(p.z)
    const group=floor(rnd()*3)*2
    const rotation=new T.Quaternion().setFromUnitVectors(up,normal)
    rotation.multiply(new T.Quaternion().setFromAxisAngle(up,tau*rnd()))
    const sizeY=size*(.78+.42*density)*(.9+.19*rnd())
    const width=size*(.83+.17*density)
    const matrix=new T.Matrix4().compose(p,rotation,V(width,sizeY,width*(.81+.34*rnd())))
    const color=new T.Color().setRGB(density,.04+.08*rnd(),rnd())
    const entry={x:p.x,z:p.z,matrix,color,group}
    if(!cells.has(k))cells.set(k,[])
    cells.get(k).push(entry)
    pending.set(vertexKey(p.x,p.y,p.z),entry)
    X=Infinity
  }
  function upload(batch,i){
    const {list,geo}=batch,n=list.length
    let mesh=batch.mesh
    if(!n){if(mesh){mesh.count=0;mesh.visible=false}return}
    if(!mesh||n>mesh.instanceMatrix.count){
      if(mesh){scene.remove(mesh);mesh.dispose()}
      mesh=batch.mesh=new T.InstancedMesh(geo,mats[i%2],max(16,T.MathUtils.ceilPowerOfTwo(n)))
      mesh.name=i%2?'Lodyžky a tobolky':'Polštářky mechu'
      mesh.frustumCulled=false;mesh.raycast=()=>{}
      scene.add(mesh)
    }
    mesh.count=n;mesh.visible=true
    for(let j=0;j<n;j++){
      mesh.setMatrixAt(j,list[j].matrix)
      mesh.setColorAt(j,list[j].color)
    }
    for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
      a.setUsage(T.DynamicDrawUsage);a.clearUpdateRanges()
      a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true
    }
  }
  function move(player){
    const {x,z}=player,angle=player.yaw??0
    if((X-x)**2+(Z-z)**2<.35**2&&Math.abs(angle-yaw)<.21)return
    if(pending.size){
      fitBark(scene,pending)
      // Cull beyond the shader fade, with a margin for the next update.
      // Fine shoots on a thumbnail-sized patch are subpixel much earlier.
      for(const group of cells.values())for(const entry of group){
        const span=V().setFromMatrixColumn(entry.matrix,2).length()
        entry.surfaceRange=(min(10,max(5.6,4.2+56*span))+.8)**2
        entry.shootRange=(min(4.95,max(2.38,1.42+32*span))+.8)**2
      }
    }
    X=x;Z=z;yaw=angle
    const dx=sin(yaw),dz=-cos(yaw)
    for(const batch of batches)batch.list.length=0
    for(let i=cell(x-11);i<=cell(x+11);i++)for(let j=cell(z-11);j<=cell(z+11);j++){
      const group=cells.get(i+256*j)
      if(!group)continue
      for(const entry of group){
        const u=entry.x-x,v=entry.z-z,d=u*u+v*v
        if(d>entry.surfaceRange||u*dx+v*dz< -2.4-.2*Math.sqrt(d))continue
        batches[entry.group].list.push(entry)
        if(d<entry.shootRange)batches[entry.group+1].list.push(entry)
      }
    }
    batches.forEach(upload)
  }
  function dispose(){
    for(const {mesh,geo} of batches){
      if(mesh){scene.remove(mesh);mesh.dispose()}
      geo.dispose()
    }
    for(const mat of mats)mat.dispose()
    cells.clear();pending.clear();batches.length=0
  }
  return {add,move,dispose}
}
