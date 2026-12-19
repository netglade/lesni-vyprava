import {needleCover} from './litter-field.js'
import {mossCover,forestLight,lighting} from './light.js'
import * as T from './vendor/three.module.min.js'
import {random, elevation, moisture, distance, pathDist, radius, terrainSurface} from './ecology.js'
const {cos,sin,PI}=Math,TAU=PI*2

// The same small grid is used for rock, trunk and mushroom clearances.
// An object touching a cell edge is indexed on both sides of that edge.
export function footprints(){
  const cells=new Map(),cell=x=>Math.floor(x/2)
  function add(x,z,r){
    const p={x,z,r}
    for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
      const key=i+256*j
      if(!cells.has(key))cells.set(key,[])
      cells.get(key).push(p)
    }
  }
  function near(x,z,r){
    for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
      const group=cells.get(i+256*j)
      if(group)for(const p of group)if((p.x-x)**2+(p.z-z)**2<(r+p.r)**2)return true
    }
    return false
  }
  return {add,near}
}

// The forager kneels and parts blades in the narrow corridor between the
// camera and the stem. Keep the roots fixed as the tips lean to either side.
export const partGrass=`
uniform vec4 reach;
void partGrass(inout vec3 p,vec3 root){
  if(reach.w<=0.)return;
  vec2 path=cameraPosition.xz-reach.xz;
  float t=clamp(dot(p.xz-reach.xz,path)/max(.001,dot(path,path)),.0,1.);
  vec2 side=vec2(-path.y,path.x)*inversesqrt(max(.001,dot(path,path)));
  float lane=dot(root.xz-reach.xz,side);
  float d=distance(p.xz,reach.xz+path*t);
  float pressure=reach.w*(1.-smoothstep(.085,.218,d));
  float h=max(.0,p.y-root.y);
  p.y-=h*pressure*.91;
  p.xz+=side*sign(lane)*pressure*h*.61;
}
`

// Close-range ground cover is real geometry. The metre-scale forest and
// centimetre-scale carpet share the same ground height and patch seed.
function patch(f,mat,month,trees){
  const rand=random(f.variant^93031),p=[],idx=[],col=[],soil=[],tone=new T.Color()
  const wet=moisture(f.x,f.z),conifer=['smrk','borovice'].includes(f.host)
  let baseHeight=0
  const vert=(x,y,z,k)=>{
    p.push(x,y,z);soil.push(baseHeight-.009);col.push(tone.r*k,tone.g*k,tone.b*k)
  }
  function strip(a,b,c,d){idx.push(a,b,d,b,c,d)}
  function stem(x,y,z,l,a,d,w,k){
    const base=p.length/3,dx=cos(a),dz=sin(a)
    for(let i=0;i<4;i++){
      const u=i/3,X=x+d*dx*u*u,Z=z+d*dz*u*u,W=w*(1-u*.97),
        h=y+l*(u-(Math.abs(d)>l*.7?.5:.2)*u*u),color=k*(.51+u*.88)
      baseHeight=ground(X,Z)
      vert(X+dz*W,h,Z-dx*W,color)
      vert(X,h+W*.6,Z,color*1.25)
      vert(X-dz*W,h,Z+dx*W,color*.74)
      if(i){
        const j=base+i*3
        strip(j-3,j-2,j+1,j);strip(j-2,j-1,j+2,j+1)
      }
    }
  }
  const veins=[]
  function leaflet(x,y,z,l,a,t,k){
    const dx=cos(a),dz=sin(a),base=p.length/3,notch=.16+rand()*.16
    baseHeight=ground(x,z)
    for(let i=0;i<=7;i++){
      const u=i/7,W=Math.pow(Math.max(.004,sin(PI*u)),.56)*l*.56*(.7+u*.65)
      for(let j=0;j<=4;j++){
        const w=(j-2)/2,offset=W*w,r=l*(u-(1-Math.abs(w))*u**5*notch)
        const h=y+t*u+.17*l*u*u+.0045*Math.abs(w)*sin(PI*u)+.0014*w*sin(u*6+a)+.0007*cos(2*w+u*5)
        veins.push(p.length/3,u,w)
        vert(x+r*dx+offset*dz,h,z+r*dz-offset*dx,k*(.57+u*.44)*(1+.26*w+(j===2?.08:0)))
        if(i&&j){const q=base+i*5+j;strip(q-6,q-5,q,q-1)}
      }
    }
  }
  const cover=[0x64882b,0x405e25,0x719126,0x455b13,0x526c1f,0x52692a,0x89992e]
  const surface=terrainSurface(),floor=surface(f.x,f.z),ground=(x,z)=>surface(x+f.x,z+f.z)-floor
  const clear=.061*f.scale
  const green=(x,z,r)=>{
    const X=f.x+x,Z=f.z+z
    return mossCover(X,Z,month,trees)*(1-T.MathUtils.smoothstep(r,.24,.61))
  }
  for(let i=0;i<1240;i++){
    const a=rand()*TAU,r=clear*.57+rand()**1.25*.57,x=r*cos(a),z=r*sin(a)
    const y=ground(x,z)-.003
    if(i<1140){
      if(rand()>=green(x,z,r))continue
      const size=.003+rand()**1.5*.013
      tone.setHex(cover[Math.floor(rand()*cover.length)])
      const k=.69+rand()*.51
      for(let j=0;j<3;j++)stem(x,y,z,size*(.75+rand()*.57),a+j*2,.002+rand()*.008,.00048+size*.025,k)
    }else if(r>clear+.055&&rand()<.08+.76*green(x,z,r)){
      tone.setHex(cover[Math.floor(rand()*cover.length)])
      const l=.012+rand()**2*.103
      for(let j=0;j<5;j++)stem(x+.006*cos(j),y,z+sin(j)*.006,l*(.4+rand()*.63),rand()*TAU,l*(.24+rand()*.46),.0014+rand()*.0012,.65+rand()*.48)
    }
  }
  for(let i=0;i<(conifer?12:19)+wet*15;i++){
    const a=rand()*TAU,r=.13+rand()*.4,x=r*cos(a),z=r*sin(a),y=ground(x,z)-.003
    if(rand()>=green(x,z,r))continue
    const l=.034+rand()*.064,s=.011+rand()*.017,b=rand()*TAU
    tone.setHex(0x648237)
    stem(x,y,z,l,b,.002,.001,1)
    tone.setHex(rand()<.5?0x527721:0x6f9429)
    for(let j=0;j<3;j++)leaflet(x,y+l*.78,z,s,b+j*TAU/3,rand()*.014-.009,.72+.26*rand())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
  const uv=new Float32Array(p.length/3*2)
  for(let i=0;i<veins.length;i+=3){uv[veins[i]*2]=veins[i+1]+1;uv[veins[i]*2+1]=veins[i+2]}
  geo.setAttribute('sod',new T.Float32BufferAttribute(soil,1))
  geo.setAttribute('sorrel',new T.BufferAttribute(uv,2))
  geo.setIndex(idx);geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,mat)
  mesh.position.set(f.x,floor,f.z)
  mesh.receiveShadow=true
  return mesh
}
export function localCover(scene,world,light,inForest=false){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  // Finely branching veins on the curved, heart-shaped wood sorrel leaflets.
  mat.onBeforeCompile=shader=>{
    shader.uniforms.pressLeft=light.pressLeft;shader.uniforms.pressRight=light.pressRight
    const varying='varying vec3 patchPoint; varying vec2 veinUV;\n'
    shader.vertexShader=varying+'attribute float sod; attribute vec2 sorrel; uniform vec3 pressLeft,pressRight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      veinUV=sorrel;
      patchPoint=(modelMatrix*vec4(transformed,1.)).xyz;
      float pressure=1.-smoothstep(.056,.116,min(distance(patchPoint,pressLeft),distance(patchPoint,pressRight)));
      transformed.y=mix(transformed.y-pressure*.041,sod,smoothstep(1.45,3.31,distance(cameraPosition.xz,patchPoint.xz)));
    `)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(veinUV.x>.5){
        float u=veinUV.x-1.,w=abs(veinUV.y);
        float rim=smoothstep(.88,1.,w);
        float rib=1.-smoothstep(.0,.06,w);
        float lines=abs(fract(u*8.15-w*1.52+w*w*.47+.05*sin(33.*u))-.5);
        float crossVein=(1.-smoothstep(.01,.085,lines))*(1.-w)*smoothstep(.02,.17,u);
        float mottle=.072*sin(47.*u+cos(w*25.))+.046*cos(32.*w-u*20.);
        diffuseColor.rgb*=vec3(.86,.95,.8)*(.84+mottle+.3*rim+.42*rib+.36*crossVein);
        diffuseColor.r+=.016*(rib+crossVein+rim);
      }`)
    if(inForest)forestLight(shader,light)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        ${inForest?`
          float lit=sunAt(patchPoint,vec3(0.,1.,0.));
          outgoingLight=outgoingLight*(.59+.60*lit)+diffuseColor.rgb*vec3(.13,.15,.12);
        `:'outgoingLight+=diffuseColor.rgb*vec3(.39,.48,.30);'}
        #include <opaque_fragment>
      `)
  }
  const details=new Map()
  let prev=null
  return {
    move(player){
      if(prev&&distance(player,prev)<.32)return
      prev={x:player.x,z:player.z}
      for(const [f,m] of details)if(distance(f,player)>5.9){
        scene.remove(m);m.geometry.dispose();details.delete(f)
      }
      for(const f of world.finds)if(distance(f,player)<4.4&&!details.has(f)){
        const mesh=patch(f,mat,world.month,world.trees);details.set(f,mesh);scene.add(mesh)
      }
    }
  }
}

// One six-blade tuft per instance. Pack the terrain tangent into each root
// so even blades at the edge of a clump meet the sloping forest floor.
export function grass(scene,world,light,sample=false){
  const rand=random(world.seed+1326),chunks=new Map(),edge=radius+8
  const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:sample?{shade:{value:light.map}}:light,
    vertexShader:`
      attribute vec4 root,slope;
      attribute vec3 tone;
      varying vec3 col;
      ${sample?'uniform sampler2D shade;':lighting}
      void main(){
        float co=cos(slope.z),si=sin(slope.z);
        vec2 axis=mat2(co,si,-si,co)*position.xz;
        vec2 foot=axis*.038;
        vec3 p=root.xyz;
        p.xz+=foot+vec2(-axis.y,axis.x)*uv.x+axis*uv.y*root.w;
        p.y+=dot(foot,slope.xy)+position.y*root.w;
        float d=distance(root.xyz,cameraPosition);
        p.y-=smoothstep(8.,16.,d)*.2;
        float occ=texture2D(shade,root.xz*(1./144.)+.5).r;
        col=tone*mix(vec3(1.),vec3(slope.w,slope.w,1.),step(.01,position.y))*(.74+.26*occ)*occ;
        ${sample?'':'col*=.72+.65*sunAt(root.xyz,vec3(0.,1.,0.));'}
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 col;void main(){gl_FragColor=vec4(pow(col,vec3(2.2)),1.);
      #include <colorspace_fragment>
    }`})
  const p=[],col=[],uv=[],idx=[]
  for(let j=0;j<6;j++){
    const a=j*2.4+rand()*.66,l=.35+.86*rand(),q=p.length/3,w=.001+rand()*.002
    for(const y of [0,0,l*.67,l*.67,l])p.push(cos(a),y,sin(a))
    uv.push(-w,0,w,0,-w,.2*l,w,.2*l,0,.6*l)
    col.push(.09,.15,.046,.09,.15,.046,.32,.44,.134,.32,.44,.134,.57,.65,.24)
    idx.push(q,q+1,q+3,q,q+3,q+2,q+2,q+3,q+4)
  }
  const stems=footprints(),coverAt=needleCover(world.trees),sprout=random(world.seed^0x3099)
  for(const f of world.finds)stems.add(f.x,f.z,.045*f.scale)
  for(let i=0,n=Math.round(26000*(edge/39)**2);i<n;i++){
    const x=(rand()*2-1)*edge,z=(rand()*2-1)*edge
    if(x*x+z*z>edge*edge||pathDist(x,z)<.69)continue
    const amount=.55+.23*cos(x*2.35+z*.44)+.26*sin(z*1.73-x*1.55)
    if(rand()>amount+.18)continue
    const size=.021+.092*rand()**1.5*amount,angle=TAU*rand(),brightness=.64+.37*rand()
    if(stems.near(x,z,.038+.73*size))continue
    // A thick, dry mat leaves fewer open pockets for grass to take root.
    const shade=coverAt(x,z)
    if(shade>.01&&sprout()<shade*(.76-.59*T.MathUtils.smoothstep(moisture(x,z),.38,.73)))continue
    const key=Math.floor(x/9)+256*Math.floor(z/9)
    if(!chunks.has(key))chunks.set(key,{roots:[],slopes:[]})
    const {roots,slopes}=chunks.get(key),y=elevation(x,z)
    roots.push(x,y-.008,z,size)
    slopes.push((elevation(x+.035,z)-y)/.035,(elevation(x,z+.035)-y)/.035,angle,brightness)
    if(sample)break
  }
  for(const {roots,slopes} of chunks.values()){
    const geo=new T.InstancedBufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('tone',new T.Float32BufferAttribute(col,3))
    geo.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),4))
    geo.setAttribute('slope',new T.InstancedBufferAttribute(new Float32Array(slopes),4))
    geo.setIndex(idx);geo.instanceCount=roots.length/4
    geo.boundingBox=new T.Box3().setFromBufferAttribute(geo.attributes.root).expandByScalar(sample?.076:.20)
    geo.boundingSphere=geo.boundingBox.getBoundingSphere(new T.Sphere())
    const m=new T.Mesh(geo,mat)
    m.userData.vegetation=true;scene.add(m)
  }
}
