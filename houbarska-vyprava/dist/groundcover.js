import {soilSampling} from './soil-sampling.js'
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
    return p
  }
  function near(x,z,r){
    for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
      const group=cells.get(i+256*j)
      if(group)for(const p of group)if((p.x-x)**2+(p.z-z)**2<(r+p.r)**2)return true
    }
    return false
  }
  // Point queries need just one cell because add indexes the entire radius.
  return {add,near,cellAt:(x,z)=>cells.get(cell(x)+256*cell(z))}
}

// Behind the stem only the actual gloves and blade can displace foliage.
// Test in 3D so a knife at ground level leaves the fronds above it alone.
export const harvestPressure=`
uniform vec4 reach;
uniform vec3 pressLeft,pressRight,bladeTip,sleeveLeft,sleeveRight;
float segmentGap(vec3 p,vec3 a,vec3 b){
  vec3 axis=b-a;
  float u=clamp(dot(p-a,axis)/max(.00001,dot(axis,axis)),0.,1.);
  return length(p-a-axis*u);
}
float toolPressure(vec3 p,float margin){
  float arm=min(segmentGap(p,pressLeft,sleeveLeft),segmentGap(p,pressRight,sleeveRight));
  float blade=segmentGap(p,bladeTip,pressRight);
  return max(1.-smoothstep(.056,.102,arm-margin),1.-smoothstep(.019,.052,blade-margin));
}
float toolPressure(vec3 p){return toolPressure(p,0.);}
vec2 towardPlayer(){
  vec2 path=cameraPosition.xz-reach.xz;
  return path*inversesqrt(max(.001,dot(path,path)));
}
float inFrontOfStem(vec3 p,vec2 dir){
  return smoothstep(.0,.055,dot(p.xz-reach.xz,dir));
}
`

export const partGrass=harvestPressure+`
float segmentGap(vec2 p,vec2 a,vec2 b){
  vec2 axis=b-a;
  float u=clamp(dot(p-a,axis)/max(.00001,dot(axis,axis)),0.,1.);
  return length(p-a-axis*u);
}
float plantOpening(vec3 p,vec3 root,vec2 dir){
  float d=segmentGap(p.xz,reach.xz,cameraPosition.xz);
  // Long leaves can cross the camera lane with both ends outside it.
  d=min(d,segmentGap(mix(root.xz,p.xz,.55),reach.xz,cameraPosition.xz));
  // Clip the lane at the vertex, even if the midpoint is in front.
  return (1.-smoothstep(.135,.29,d))*inFrontOfStem(p,dir);
}
float plantPressure(vec3 p,vec3 root,vec2 dir){
  return max(plantOpening(p,root,dir),toolPressure(p));
}
void bendPlant(inout vec3 p,vec3 root,vec2 dir,float bend){
  vec2 side=vec2(-dir.y,dir.x);
  bend*=smoothstep(.0,.93,reach.w);
  p.y-=bend*.99;
  p.xz+=side*sign(dot(root.xz-reach.xz,side))*bend*.65;
}
void partGrass(inout vec3 p,vec3 root){
  if(reach.w<=0.||distance(p.xz,reach.xz)>1.2)return;
  vec2 dir=towardPlayer();
  float pressure=plantPressure(p,root,dir);
  #ifdef GRASS
    // A blade pressed at its base must carry its arch down with it.
    pressure=max(pressure,plantPressure(root,root,dir));
  #endif
  // A frond rooted uphill can sit above the knife even when horizontal.
  // Let its free end follow the ground down, keeping its base anchored.
  float floorY=min(root.y,reach.y+.003+.11*distance(p.xz,reach.xz));
  float rest=mix(root.y,floorY,smoothstep(.0,.12,length(p-root)));
  bendPlant(p,root,dir,max(.0,p.y-rest)*pressure);
}
`

// Both the scanned shoots and the fine blades grow in fixed world cells.
// The camera selects cells, never their seed, density or centre of growth.
export function coverCells(player,seed,size,range){
  const cells=new Map(),{x,z}=player
  for(let i=Math.floor((x-range)/size);i<=Math.floor((x+range)/size);i++){
    for(let j=Math.floor((z-range)/size);j<=Math.floor((z+range)/size);j++){
      const X=(i+.5)*size,Z=(j+.5)*size,key=i+256*j
      const dx=Math.max(0,Math.abs(X-x)-size*.5),dz=Math.max(0,Math.abs(Z-z)-size*.5)
      if(dx*dx+dz*dz<=range*range)cells.set(key,{x:X,z:Z,size,variant:seed^Math.imul(key,0x63d83595)})
    }
  }
  return cells
}
function patch(cell,mat,month,trees,stems){
  const rand=random(cell.variant^93031),p=[],idx=[],col=[],soil=[],tone=new T.Color()
  const rank=random(cell.variant^0x5d1a7),uv=[]
  let baseHeight=0
  const vert=(x,y,z,k,u=0,v=0)=>{
    p.push(x,y,z);soil.push(baseHeight-.009);col.push(tone.r*k,tone.g*k,tone.b*k)
    uv.push(u,v)
  }
  function strip(a,b,c,d){idx.push(a,b,d,b,c,d)}
  function stem(x,y,z,l,a,d,w,k,moss=false){
    const base=p.length/3,dx=cos(a),dz=sin(a)
    // Moss has no leaf veins. Use its UV pair for a stable visibility
    // threshold shared by every vertex of a shoot.
    const tag=moss?-1:0,threshold=moss?rank():0
    for(let i=0;i<4;i++){
      const u=i/3,X=x+d*dx*u*u,Z=z+d*dz*u*u,W=w*(1-u*.97),
        h=y+l*(u-(Math.abs(d)>l*.7?.5:.2)*u*u),color=k*(.51+u*.88)
      baseHeight=ground(X,Z)
      vert(X+dz*W,h,Z-dx*W,color,tag,threshold)
      vert(X,h+W*.6,Z,color*1.25,tag,threshold)
      vert(X-dz*W,h,Z+dx*W,color*.74,tag,threshold)
      if(i){
        const j=base+i*3
        strip(j-3,j-2,j+1,j);strip(j-2,j-1,j+2,j+1)
      }
    }
  }
  function leaflet(x,y,z,l,a,t,k,herb){
    const dx=cos(a),dz=sin(a),base=p.length/3,notch=.16+herb()*.16
    baseHeight=ground(x,z)
    for(let i=0;i<=7;i++){
      const u=i/7,W=Math.pow(Math.max(.004,sin(PI*u)),.56)*l*.56*(.7+u*.65)
      for(let j=0;j<=4;j++){
        const w=(j-2)/2,offset=W*w,r=l*(u-(1-Math.abs(w))*u**5*notch)
        const h=y+t*u+.17*l*u*u+.0045*Math.abs(w)*sin(PI*u)+.0014*w*sin(u*6+a)+.0007*cos(2*w+u*5)
        vert(x+r*dx+offset*dz,h,z+r*dz-offset*dx,k*(.57+u*.44)*(1+.26*w+(j===2?.08:0)),u+1,w)
        if(i&&j){const q=base+i*5+j;strip(q-6,q-5,q,q-1)}
      }
    }
  }
  const cover=[0x64882b,0x405e25,0x719126,0x455b13,0x526c1f,0x52692a,0x89992e]
  const surface=terrainSurface(),floor=surface(cell.x,cell.z),ground=(x,z)=>surface(x+cell.x,z+cell.z)-floor
  const size=cell.size,area=size*size
  for(let i=0;i<area*25;i++){
    const x=(rand()-.5)*size,z=(rand()-.5)*size,X=cell.x+x,Z=cell.z+z
    const green=mossCover(X,Z,month,trees)
    if(rand()>=green)continue
    const wet=moisture(X,Z),a=rand()*TAU
    const count=3+Math.floor(rand()*6),length=.007+.013*wet+.008*rand()
    for(let j=0;j<count;j++){
      const b=j*2.4+a,r=rand()*.082,dx=x+r*cos(b),dz=z+r*sin(b)
      const l=length*(1-r*6)*(.62+.51*rand())
      tone.setHex(cover[Math.floor(rand()*cover.length)])
      const heightScale=stems.near(cell.x+dx,cell.z+dz,0)?.27:1
      stem(dx,ground(dx,dz)-.002,dz,l*heightScale,b,.002+rand()*.006,.00067+l*.029,.71+.54*rand(),true)
    }
    // A taller tuft or a wood sorrel plant can reach into the cut. Only
    // suppress that shoot, keeping all other plants on their own seed.
    const herb=random(cell.variant^Math.imul(i+1,0x2d531))
    if(herb()>.22||stems.near(X,Z,.062))continue
    const y=ground(x,z)-.003
    if(herb()<.69){
      const l=.027+herb()**2*.076
      for(let j=0;j<5;j++)stem(x+.006*cos(j),y,z+sin(j)*.006,l*(.4+herb()*.63),herb()*TAU,l*(.24+herb()*.46),.0014+herb()*.0012,.65+herb()*.48)
    }else{
      const l=.034+herb()*.064,s=.011+herb()*.017
      tone.setHex(0x648237)
      stem(x,y,z,l,a,.002,.001,1)
      tone.setHex(herb()<.5?0x527721:0x6f9429)
      for(let j=0;j<3;j++)leaflet(x,y+l*.78,z,s,a+j*TAU/3,herb()*.014-.009,.72+.26*herb(),herb)
    }
  }
  if(!p.length)return null
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
  geo.setAttribute('sod',new T.Float32BufferAttribute(soil,1))
  geo.setAttribute('sorrel',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(idx);geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,mat)
  mesh.position.set(cell.x,floor,cell.z)
  mesh.receiveShadow=true
  return mesh
}
export function localCover(scene,world,light,inForest=false){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  // Finely branching veins on the curved, heart-shaped wood sorrel leaflets.
  mat.onBeforeCompile=shader=>{
    if(light.soilMap){
      shader.uniforms.soilMap=light.soilMap;shader.uniforms.soilEye=light.soilEye
      shader.uniforms.mossGrid=light.mossGrid
      shader.vertexShader=soilSampling+shader.vertexShader
    }
    for(const key of ['pressLeft','pressRight','bladeTip','sleeveLeft','sleeveRight','reach'])shader.uniforms[key]=light[key]
    const varying='varying vec3 patchPoint; varying vec2 veinUV;\n'
    shader.vertexShader=partGrass+varying+'attribute float sod; attribute vec2 sorrel;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      veinUV=sorrel;
      patchPoint=(modelMatrix*vec4(transformed,1.)).xyz;
      ${light.soilMap?'float lift=soilLift(patchPoint.xz);patchPoint.y+=lift;':''}
      vec3 original=patchPoint;
      partGrass(patchPoint,patchPoint-vec3(0.,max(.0,position.y-sod),0.));
      transformed+=patchPoint-original;
      float fade=smoothstep(1.28,2.52,distance(cameraPosition.xz,patchPoint.xz));
      ${inForest?'':'transformed.y-=.041*(1.-smoothstep(.056,.116,distance(patchPoint,pressLeft)));'}
      if(sorrel.x<0.)veinUV.y-=fade;
      else transformed.y=mix(transformed.y,sod,fade);
      ${light.soilMap?'transformed.y+=lift;':''}
    `)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(veinUV.x<0.&&veinUV.y<0.)discard;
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
  const details=new Map(),stems=footprints()
  for(const f of world.finds)stems.add(f.x,f.z,.041*f.scale)
  let prev=null
  return {
    move(player){
      if(prev&&distance(player,prev)<.32)return
      prev={x:player.x,z:player.z}
      // The standalone model catalogue requests a single specimen.
      const cells=world.seed===undefined?new Map([[0,{...player,size:1}]]):coverCells(player,world.seed,1.5,3.15)
      for(const [key,m] of details)if(!cells.has(key)){
        if(m){scene.remove(m);m.geometry.dispose()}
        details.delete(key)
      }
      for(const [key,cell] of cells)if(!details.has(key)){
        const mesh=patch(cell,mat,world.month,world.trees,stems)
        details.set(key,mesh)
        if(mesh)scene.add(mesh)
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
      ${light.soilMap?soilSampling:''}
      attribute vec4 root,slope;
      attribute vec3 tone;
      varying vec3 col; varying float coverage;
      ${sample?'uniform sampler2D shade;':lighting+partGrass}
      void main(){
        float co=cos(slope.z),si=sin(slope.z);
        vec2 axis=mat2(co,si,-si,co)*position.xz;
        vec2 foot=axis*.038;
        float d=distance(root.xyz,cameraPosition);
        float fine=smoothstep(.7,3.8,d);
        coverage=${sample?'1.':'1.-fine'};
        vec3 p=root.xyz;
        p.xz+=foot+vec2(-axis.y,axis.x)*uv.x*(1.+.32*fine)+axis*uv.y*root.w;
        p.y+=dot(foot,slope.xy)+position.y*root.w;
        ${light.soilMap?'p.y+=soilLift(root.xz+foot);':''}
        ${sample?'':`float sway=sin(1.72*time+root.z*1.31+root.x);
        p.xz+=vec2(.17,.07)*windStrength*(1.3+.82*sway)*position.y*position.y*root.w;
        partGrass(p,p-vec3(0.,position.y*root.w,0.));`}
        p.y-=smoothstep(8.,16.,d)*.2;
        float occ=texture2D(shade,root.xz*(1./144.)+.5).r;
        vec3 blade=mix(tone,vec3(.29,.375,.125),fine*.55);
        col=blade*mix(vec3(1.),vec3(slope.w,slope.w,1.),step(.01,position.y))*(.74+.26*occ)*occ;
        ${sample?'':'col*=.72+.65*sunAt(root.xyz,vec3(0.,1.,0.));'}
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 col; varying float coverage;void main(){gl_FragColor=vec4(pow(col,vec3(2.2)),coverage);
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
    m.userData.drawDistance=16;scene.add(m)
  }
}
