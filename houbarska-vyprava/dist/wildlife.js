import * as T from './vendor/three.module.min.js'
import {elevation,random,sign,radius} from './ecology.js'
import {lighting} from './light.js'
import {climbingStem} from './trees.js'

const {PI,sin,cos,min,max,sqrt,abs,hypot,floor}=Math,TAU=2*PI
const strides={deer:3.14,hare:1.76,squirrel:.84}
// Distances in metres, speed in metres per second.
const crossings={
  deer:{distance:[12.4,21.4],length:[12,20],speed:[5.65,6.75],clearance:.31,height:.66,salt:0x74fd},
  hare:{distance:[8.6,13.6],length:[9,14],speed:[4.3,5.6],clearance:.18,height:.28,salt:0x8c36},
  squirrel:{distance:[7,9],length:[6,10],speed:[3.2,4.2],clearance:.12,height:.15,salt:0x473b},
  bird:{distance:[7.2,15.3],length:[16,27],speed:[8.2,10.1],clearance:.15,height:2.4,salt:0x15fe}
}
const clip=x=>max(0,min(1,x))
const smooth=(a,b,x)=>{const u=clip((x-a)/(b-a));return u*u*(3-2*u)}
const mix=(a,b,t)=>a+(b-a)*t
const swatch=hex=>[(hex>>16)/255,(hex>>8&255)/255,(hex&255)/255]
const shade=(c,k)=>c.map(x=>x*k)
const tone=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t))

function group(parent,x=0,y=0,z=0){
  const g=new T.Group()
  g.position.set(x,y,z);parent.add(g)
  return g
}

// All skin and feather colours pass through the same forest shadow and
// atmospheric perspective as the trunks. No invisible meshes catch input.
function surface(uniforms){
  return new T.ShaderMaterial({side:T.DoubleSide,forceSinglePass:true,transparent:true,
    uniforms:{...uniforms,visibility:{value:0}},
    vertexShader:`
    attribute vec3 pigment;
    varying vec3 wp,N,base;
    void main(){
      wp=(modelMatrix*vec4(position,1.)).xyz;
      N=normalize(mat3(modelMatrix)*normal);
      base=pigment;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }`,
    fragmentShader:lighting+`
    varying vec3 wp,N,base;
    uniform float visibility;
    void main(){
      if(visibility<.002)discard;
      vec3 n=normalize(N);
      if(!gl_FrontFacing)n=-n;
      vec3 c=lambert(base,n,sunAt(wp,n)*.86,.94,.13);
      float rim=1.-abs(dot(n,normalize(cameraPosition-wp)));
      c+=base*max(0.,dot(n,sunVector))*rim*rim*.22;
      gl_FragColor=vec4(pow(max(vec3(.0),exposed(c,wp)),vec3(2.2)),visibility);
      #include <colorspace_fragment>
    }`})
}

function mesh(parent,mat,p,c,ix){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('pigment',new T.Float32BufferAttribute(c,3))
  g.setIndex(ix);g.computeVertexNormals()
  const m=new T.Mesh(g,mat)
  m.raycast=()=>{}
  parent.add(m)
  return m
}

// Cross sections run along the animal's sagittal plane, in metres. Staggered
// colour rings leave the throat pale and put a darker line along the spine.
function loft(parent,mat,sections,paint,n=16){
  const p=[],c=[],ix=[]
  for(let i=0;i<sections.length;i++){
    const [x,y,h,w]=sections[i]
    const a=sections[max(0,i-1)],b=sections[min(sections.length-1,i+1)]
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0])
    for(let j=0;j<n;j++){
      const u=cos(TAU*j/n),v=sin(TAU*j/n),z=w*v
      p.push(x-h*u*sin(angle),y+h*u*cos(angle),z)
      c.push(...paint(i,u,v))
      if(i){
        const q=i*n+j,r=i*n+(j+1)%n
        ix.push(q-n,r-n,q,q,r-n,r)
      }
    }
  }
  return mesh(parent,mat,p,c,ix)
}
function oval(parent,mat,x,y,z,l,h,w,c){
  const bands=Array.from({length:11},(_,i)=>{
    const a=PI*i/10
    return [-cos(a)*l,0,h*sin(a),w*sin(a)]
  })
  const m=loft(parent,mat,bands,()=>c,12)
  m.position.set(x,y,z)
  return m
}

// A contact patch stretches and softens during flight. Its vertices follow the
// ground under the belly instead of tilting with the bounding animal.
function groundShadow(root,mat,length,width){
  const g=new T.PlaneGeometry(length,width,12,6).rotateX(-PI*.5)
  const shadow=new T.ShaderMaterial({transparent:true,depthWrite:false,
    uniforms:{visibility:mat.uniforms.visibility,strength:{value:0}},
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 st;
      uniform float strength,visibility;
      void main(){
        float r=length(st-.5);
        gl_FragColor=vec4(.008,.006,.003,visibility*strength*(1.-smoothstep(.0,.49,r)));
      }`})
  const m=new T.Mesh(g,shadow);m.raycast=()=>{};root.add(m)
  const p=g.attributes.position
  return (terrain,air,offGround=false)=>{
    m.visible=!offGround
    if(offGround)return
    for(let i=0;i<p.count;i++)p.setY(i,terrain(p.getX(i),p.getZ(i))+.014)
    p.needsUpdate=true
    shadow.uniforms.strength.value=.48-.25*air
  }
}

// A different joint sequence for foreleg (elbow, carpus) and hind leg
// (stifle, hock). The planted hoof travels backwards at ground speed in the
// local frame, while the carpus folds and reaches ahead during suspension.
function leg(root,mat,front,side,coat){
  const z=side*(front?.071:.089),skin=shade(coat,side>0?.81:.70)
  const dark=swatch(0x30271f)
  function bone(length,profile,col){
    const g=loft(root,mat,profile.map(([t,r,w])=>[t*length,0,r,w||r*.83]),(i,u)=>shade(col,.91+.11*u),12)
    return (a,b)=>{
      const x=b[0]-a[0],y=b[1]-a[1]
      g.position.set(a[0],a[1],z)
      g.rotation.z=Math.atan2(y,x)
      g.scale.x=hypot(x,y)/length
    }
  }
  const upper=bone(.21,front?
    [[-.15,0],[-.02,.051],[.25,.071],[.69,.050],[.95,.034],[1.09,.020],[1.13,0]]:
    [[-.34,0],[-.15,.082],[.12,.111],[.41,.096],[.86,.053],[1.04,.034],[1.13,0]],skin)
  const lower=bone(.24,[[-.14,0],[-.03,.034],[.24,front?.030:.045],[.77,.018],[1,.023],[1.08,0]],shade(skin,.93))
  const cannon=bone(.202,[[-.09,0],[0,.021],[.2,.015],[.81,.013],[.96,.018],[1.07,0]],shade(skin,.86))
  const toe=bone(.047,[[-.18,0],[.06,.018],[.52,.022],[.9,.015],[1,0]],dark)
  const offset=(front?.79:.025)+side*.047
  return (phase,stride,hip,terrain)=>{
    const t=(phase-offset+1.5)%1-.5,stand=.076
    const u=clip((t<0?t+1-stand:t-stand)/(1-2*stand)),a=u*PI
    const anchor=front?.268:-.277
    const dx=abs(t)<=stand?-stride*t:
      stride*mix(-stand,stand,smooth(.10,.85,u))-(front?.12:.16)*sin(2*a)
    const x=anchor+dx
    const ground=terrain(x,z)
    const lift=sin(a)*sin(a)*(front?.325:.296)
    const foot=[x,ground+lift+.009]
    const ankle=[x-.027-lift*.055,foot[1]+.044]
    const direction=front?-1:1
    const elbow=[hip[0]+direction*(front?.064:.103)+dx*.28,hip[1]-(front?.185:.201)+lift*.1]
    const mx=ankle[0]-elbow[0],my=ankle[1]-elbow[1]
    const d=max(.001,hypot(mx,my)),bend=min(.198,sqrt(max(.0005,.233*.233-d*d*.25)))
    const knee=[elbow[0]+mx*.54+direction*bend*my/d,elbow[1]+my*.54-direction*bend*mx/d]
    upper(hip,elbow);lower(elbow,knee);cannon(knee,ankle);toe(ankle,foot)
  }
}

function roe(parent,mat,autumn){
  const root=group(parent),body=group(root),neck=group(body,.238,.024)
  const coat=tone(swatch(0xa5663b),swatch(0x796351),autumn)
  const pale=swatch(0xe4d6b7),nose=swatch(0x211c19)
  const fur=(i,u,v)=>shade(coat,.98+.085*cos(i*.83+u*1.72)-.19*max(0,u)**8+.022*sin(i*7+v*21))
  loft(body,mat,[
    [-.478,.006,0,0],[-.459,.006,.091,.068],[-.397,.006,.137,.116],
    [-.319,.008,.163,.143],[-.221,.006,.15,.149],[-.124,.003,.136,.128],
    [.006,-.012,.154,.136],[.126,-.027,.179,.148],[.223,-.019,.172,.147],
    [.302,-.018,.148,.115],[.346,.002,.112,.088],[.386,.006,0,0]
  ],(i,u,v)=>{
    const rump=smooth(3.1,1.3,i+.58*u)*smooth(.78,.28,u)
    const belly=smooth(-.59,-.98,u)*.61
    return tone(fur(i,u,v),pale,max(rump,belly))
  },24)
  loft(neck,mat,[
    [-.048,-.064,.095,.089],[.021,-.016,.121,.106],[.082,.054,.094,.084],
    [.127,.108,.085,.068],[.16,.172,.074,.059],[.187,.235,.056,.053],[.193,.275,.038,.045]
  ],(i,u,v)=>tone(fur(i,u,v),pale,smooth(-.52,-.96,u)*smooth(1,5,i)*.65))
  const head=group(neck,.181,.235)
  loft(head,mat,[
    [-.047,.015,0,0],[-.027,.023,.052,.041],[.016,.025,.073,.064],
    [.061,.014,.069,.061],[.096,-.003,.049,.048],[.142,-.02,.038,.036],
    [.174,-.027,.033,.031],[.19,-.029,.022,.023],[.2,-.028,0,0]
  ],(i,u,v)=>tone(shade(fur(i,u,v),1.-.24*smooth(3,6,i)),pale,
    smooth(-.29,-.94,u)*.86+smooth(4,7,i)*.12))
  oval(head,mat,.186,-.017,0,.022,.017,.031,nose)
  const ears=[]
  for(const s of [-1,1]){
    oval(head,mat,.072,.022,s*.055,.019,.016,.009,swatch(0x74513c))
    oval(head,mat,.075,.023,s*.061,.012,.010,.0065,swatch(0x171210))
    oval(head,mat,.08,.026,s*.067,.0028,.0023,.0012,pale)
    const ear=group(head,-.003,.065,.037*s)
    loft(ear,mat,[[0,0,.013,.012],[.001,.038,.017,.026],[.001,.076,.013,.031],[-.008,.109,.009,.021],[-.017,.144,0,0]],
      (i,u)=>tone(shade(coat,i===4?.31:.64),pale,smooth(-.2,-.85,u)*smooth(4.1,2.4,i)*.90))
    ears.push(ear)
  }
  const legs=[-1,1].flatMap(side=>[true,false].map(front=>({front,pose:leg(root,mat,front,side,coat)})))
  const shadow=groundShadow(root,mat,1.48,.67)
  return {root,pose(path,t,elapsed){
    const {x:px,z:pz,dx,dz,length}=path,py=elevation(px,pz)
    root.position.set(px,py,pz);root.rotation.y=-Math.atan2(dz,dx)
    const terrain=(u,v)=>elevation(px+dx*u-dz*v,pz+dz*u+dx*v)-py
    const stride=length/Math.round(length/strides.deer),phase=t*length/stride%1
    const air=sin(PI*clip((phase-.104)/.607))**2
    const slope=terrain(.5,0)-terrain(-.5,0)
    const angle=.126*sin(TAU*(phase+.064))+Math.atan(slope)*.74
    body.rotation.z=angle
    body.position.y=.615+.237*air-.042*cos(TAU*phase)+.014*sin(elapsed*3.2)
    neck.rotation.z=-.246-.59*angle+.048*cos(TAU*phase)
    head.rotation.z=-.07-.38*angle+.056*sin(TAU*phase+.3)
    head.rotation.y=.108*sin(2.1*elapsed+.4)
    for(let i=0;i<ears.length;i++){
      ears[i].rotation.x=(i*2-1)*(.46+.13*cos(elapsed*4.8+i*2))
      ears[i].rotation.z=.56+.132*sin(TAU*phase+i*.69)
    }
    for(const {front,pose} of legs){
      const offset=front?.251:-.293
      pose(phase,stride,[offset*cos(angle),body.position.y+offset*sin(angle)+(front?-.009:.035)],terrain)
    }
    shadow(terrain,air)
  }}
}

// Bounding mammals land on their forefeet, swing the rear feet forward on
// either side, then push off with both hind legs almost together.
function boundingLeg(root,mat,front,side,coat,isSquirrel){
  const z=side*(front?(isSquirrel?.05:.036):.062)
  function segment(radius,colour){
    const m=oval(root,mat,0,0,z,.5,radius,radius*.79,colour)
    return (a,b)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1]
      m.position.set((a[0]+b[0])*.5,(a[1]+b[1])*.5,z)
      m.scale.x=hypot(dx,dy)+radius*.82
      m.rotation.z=Math.atan2(dy,dx)
    }
  }
  const upper=segment(front?.028:.059,shade(coat,.88))
  const calf=segment(front?.016:.024,shade(coat,.82))
  const paw=segment(front?.012:.015,isSquirrel?shade(coat,.63):swatch(0xb49571))
  const contact=(front?.86:.09)+side*(front?.028:.012)
  return (phase,stride,hip,terrain,grip)=>{
    let grasp
    if(grip){
      // Short paired pulls on bark. On the way down the hind feet point
      // back up the trunk, anchoring the squirrel as the forepaws reach.
      const {cycle,effort,turn,leap}=grip
      const pivot=sin(PI*turn)
      const t=(cycle+turn+(front?.5:0)+side*.045+1)%1
      const reach=(t<.5?.5-2*t:smooth(.5,1,t)-.5)*(effort+.55*pivot)
      const lift=sin(PI*clip((t-.5)*2))*(effort+.6*pivot)
      const x=(front?.219:-.174)+.29*reach+(front?.07:-.07)*leap
      const toe=[x,.006+.072*lift+.046*leap]
      const wrist=[x+(front?-.056:mix(-.072,.072,turn)),toe[1]+(front?.034:.054)]
      const joint=[hip[0]+(front?-.04:.071)+.05*reach,hip[1]-.062+.024*lift]
      if(grip.weight===1){
        upper(hip,joint);calf(joint,wrist);paw(wrist,toe)
        return
      }
      grasp=[joint,wrist,toe]
    }
    const t=(phase-contact+1.5)%1-.5,stand=front?.053:.063
    const u=clip(((t< -stand?t+1:t)-stand)/(1-2*stand))
    const swing=sin(PI*u),reach=front?(isSquirrel?.056:.098):.163
    const dx=abs(t)<=stand?-stride*t:
      stride*mix(-stand,stand,smooth(.14,.86,u))-reach*sin(TAU*u)
    const x=(front?.194:-.021)+dx
    const floor=terrain(x,z)+.01
    // At landing the spine drops faster than the feet unfold. Reserve
    // space for the hock below the hip, including on an uphill stride.
    const lift=front?(isSquirrel?.128:.19):.136
    const toe=[x,floor+min(swing*swing*lift,max(0,hip[1]-floor-(front?.096:.141)))]
    const angle=(front?.19:.25)+swing*(front?1.31:.87)+.33*sin(TAU*u)-(isSquirrel?.46*swing:0)
    const len=front?.06:isSquirrel?.087:.119
    const ankle=[x-len*cos(angle),toe[1]+len*sin(angle)]
    const vx=ankle[0]-hip[0],vy=ankle[1]-hip[1],d=max(.001,hypot(vx,vy))
    const bend=(front?-1:1)*sqrt(max(.00009,(front?.117:.158)**2-.25*d*d))
    const knee=[hip[0]+.5*vx-bend*vy/d,hip[1]+min(front?-.046:-.056,.5*vy+bend*vx/d)]
    if(grasp)for(const [i,p] of [knee,ankle,toe].entries()){
      p[0]=mix(p[0],grasp[i][0],grip.weight)
      p[1]=mix(p[1],grasp[i][1],grip.weight)
    }
    upper(hip,knee);calf(knee,ankle);paw(ankle,toe)
  }
}

function hare(parent,mat){
  const root=group(parent),body=group(root),head=group(body,.198,.067)
  const coat=swatch(0x9f7751),cream=swatch(0xe4d5b9),dark=swatch(0x29221e)
  const fur=(i,u,v)=>tone(shade(coat,1-.28*max(0,u)**3+.085*sin(17*i+v*23)),cream,smooth(-.46,-.91,u))
  loft(body,mat,[[-.247,.004,0,0],[-.224,.013,.067,.062],[-.163,.031,.109,.089],
    [-.09,.025,.113,.09],[-.005,.002,.095,.079],[.074,-.005,.086,.07],
    [.138,.005,.083,.061],[.18,.042,.063,.052],[.209,.067,.04,.034]],fur,24)
  loft(head,mat,[[-.05,.012,0,0],[-.027,.023,.052,.045],[.018,.027,.063,.054],
    [.063,.013,.049,.043],[.104,-.001,.032,.031],[.121,.001,0,0]],fur,20)
  oval(head,mat,.114,.006,0,.01,.008,.015,dark)
  const tail=group(body,-.218,.023)
  loft(tail,mat,[[-.091,.028,0,0],[-.057,.022,.025,.023],[-.015,.005,.03,.027],[.012,0,0,0]],
    (i,u)=>tone(cream,dark,smooth(-.12,.41,u)))
  const ears=[]
  for(const s of [-1,1]){
    oval(head,mat,.045,.037,.046*s,.019,.014,.006,cream)
    oval(head,mat,.047,.038,.051*s,.012,.011,.005,dark)
    oval(head,mat,.05,.042,.056*s,.0023,.0023,.001,cream)
    const ear=group(head,-.012,.063,.023*s)
    loft(ear,mat,[[0,0,.012,.01],[.001,.042,.016,.018],
      [-.003,.094,.014,.021],[-.008,.129,.01,.016],[-.014,.151,.006,.009],[-.016,.158,0,0]],
      (i,u)=>tone(tone(coat,cream,smooth(-.1,-.82,u)*.86),dark,smooth(2.94,3.8,i)))
    ears.push(ear)
  }
  return boundingAnimal(root,mat,body,coat,'hare',(phase,air,angle,elapsed)=>{
    head.rotation.z=-.51*angle-.096
    tail.rotation.z=.11-.34*air
    for(let i=0;i<ears.length;i++){
      ears[i].rotation.z=.49+.24*i+.56*air+.082*sin(7*elapsed+i)
      ears[i].rotation.x=(i*2-1)*(.18+.075*sin(TAU*phase+i))
    }
  })
}

function squirrel(parent,mat){
  const root=group(parent),body=group(root),head=group(body,.181,.076)
  const coat=swatch(0xc15b27),cream=swatch(0xf1dfbd),dark=swatch(0x291913)
  const fur=(i,u,v)=>tone(shade(coat,1-.21*max(0,u)**3+.06*sin(i*7+v*15)),cream,smooth(-.4,-.83,u))
  loft(body,mat,[[-.227,.01,0,0],[-.209,.022,.063,.055],[-.157,.034,.098,.079],
    [-.084,.034,.101,.084],[.012,.018,.081,.068],[.106,.013,.077,.061],
    [.164,.049,.069,.056],[.201,.082,.038,.036]],fur,20)
  loft(head,mat,[[-.052,.014,0,0],[-.035,.019,.056,.046],[.007,.023,.071,.061],
    [.052,.017,.063,.054],[.086,.002,.041,.039],[.115,-.002,.021,.022],[.126,0,0,0]],fur,20)
  oval(head,mat,.119,.006,0,.01,.009,.014,dark)
  for(const s of [-1,1]){
    oval(head,mat,.052,.035,s*.051,.022,.019,.007,cream)
    oval(head,mat,.054,.037,s*.056,.016,.016,.009,dark)
    oval(head,mat,.059,.043,s*.064,.003,.003,.0015,cream)
    const ear=group(head,-.008,.069,s*.031)
    ear.rotation.x=s*.29
    loft(ear,mat,[[0,0,.017,.014],[-.006,.026,.015,.022],[-.014,.051,.011,.016],
      [-.021,.067,.007,.008],[-.037,.101,0,0]],(i,u)=>tone(
      tone(coat,cream,.66*smooth(-.15,-.88,u)),dark,smooth(1.9,3.8,i)*.87))
  }
  const tail=group(body,-.185,.047)
  loft(tail,mat,[[.016,0,0,0],[-.04,.008,.032,.029],[-.111,.028,.054,.045],
    [-.179,.071,.078,.062],[-.218,.142,.103,.08],[-.229,.223,.119,.091],
    [-.21,.303,.121,.092],[-.168,.369,.109,.083],[-.108,.409,.081,.063],
    [-.047,.424,.052,.042],[.005,.415,.027,.02],[.037,.394,0,0]],(i,u,v)=>{
    const red=shade(coat,.83+.17*cos(31*v+3*u)+.1*sin(47*v-i*.52))
    return tone(red,cream,.35*smooth(.42,.98,u)+.2*smooth(7,11,i))
  },40)
  return boundingAnimal(root,mat,body,coat,'squirrel',(phase,air,angle,elapsed,grip)=>{
    head.rotation.y=0
    head.rotation.z=-.64*angle-.08
    tail.rotation.z=.16+.72*air-.58*angle+.1*sin(TAU*phase-.7)
    tail.rotation.y=.14*sin(9*elapsed)
    if(grip){
      const {effort,turn,leap,weight,direction}=grip
      head.rotation.z=mix(head.rotation.z,.12+.16*(1-effort)-angle+.045*sin(8*elapsed),weight)
      head.rotation.y=weight*(.41*sin(4*elapsed)*(1-effort)+.28*direction*sin(PI*turn))
      tail.rotation.z=mix(tail.rotation.z,.95-.29*turn+.13*sin(TAU*phase-.6)*effort-.39*leap+.065*sin(6*elapsed),weight)
      tail.rotation.y=mix(tail.rotation.y,.18*sin(5*elapsed)-.45*direction*sin(PI*turn),weight)
    }
  })
}

// Keep limb motion in the same local proportions for both sizes. Convert
// foot samples to world metres and back so planted paws follow the slope.
function boundingAnimal(root,mat,body,coat,kind,pose){
  const isSquirrel=kind==='squirrel',size=isSquirrel?.5:1,stride=strides[kind]
  root.scale.setScalar(size)
  const legs=[-1,1].flatMap(s=>[false,true].map(front=>({front,move:boundingLeg(root,mat,front,s,coat,isSquirrel)})))
  const shadow=groundShadow(root,mat,.81,.35)
  return {root,pose(path,t,elapsed){
    const {x:px,z:pz,dx,dz,length,grip}=path,py=elevation(px,pz)
    root.position.set(px,py,pz);root.rotation.set(0,-Math.atan2(dz,dx),0)
    if(grip){
      root.position.copy(grip.point)
      root.rotation.set(0,PI-grip.azimuth,grip.tilt,'YXZ')
      root.rotateY(PI*grip.turn*grip.direction)
    }
    const terrain=(u,v)=>(elevation(px+size*(dx*u-dz*v),pz+size*(dz*u+dx*v))-py)/size
    const jumps=Math.round(length/stride),phase=grip?grip.cycle%1:t*jumps%1
    const air=sin(PI*clip((phase-.14)/.68))**2
    const angle=grip ? .086*grip.effort*sin(TAU*phase) : .218*sin(TAU*phase)+Math.atan2(terrain(.27,0)-terrain(-.27,0),.54)*.82
    body.rotation.z=angle
    body.position.y=grip ? mix(.177,.149+.028*grip.leap+.018*grip.effort*air,grip.weight)
      : .194+air*(.158+.029*cos(elapsed*6))-.017*cos(TAU*phase)
    pose(phase,air,angle,elapsed,grip)
    for(const {front,move} of legs){
      const x=front?.133:-.144
      move(phase,length/jumps/size,[x*cos(angle),body.position.y+x*sin(angle)+(front?-.019:.018)],terrain,grip)
    }
    shadow(terrain,air,!!grip)
  }}
}

// Separate humerus and wrist transforms produce a short folded upstroke and
// a full-length power stroke. Hand feathers overlap the trailing secondaries.
function flightFeathers(parent,mat,side,jay){
  const shoulder=group(parent,.022,.025,side*.022)
  const wrist=group(shoulder,.005,0,side*.123)
  const charcoal=swatch(0x302e32),blue=swatch(0x587ca4),cream=swatch(0xdcd6c7)
  const brown=swatch(jay?0x86614d:0x403a37)
  function panel(bone,feathers,mantle){
    const p=[],c=[],ix=[]
    for(const [x,z,tipX,tipZ,width,k] of feathers){
      const vx=tipX-x,vz=tipZ-z,len=hypot(vx,vz)
      const normalX=vz/len,normalZ=-vx/len
      const start=p.length/3
      for(let j=0;j<=5;j++){
        const t=j/5,w=width*(.36+.99*sin(PI*t*.84))*smooth(1,.78,t)
        const height=.004*sin(t*PI)+.00086*k
        for(const lateral of [-1,0,1]){
          const offset=w*lateral
          p.push(mix(x,tipX,t)+offset*normalX,height-.0027*abs(lateral)-.006*t*t,
            side*(mix(z,tipZ,t)+offset*normalZ))
          const band=mantle?
            (jay&&k>2&&j===2?blue:jay&&j===3?cream:j<3?brown:charcoal):
            (jay&&j===1&&k>2?blue:charcoal)
          c.push(...shade(band,(lateral?.84:1.04)+.09*sin(k*9)))
        }
        if(j){
          const q=start+j*3
          for(const d of [0,1])ix.push(q+d-3,q+d,q+d-2,q+d-2,q+d,q+d+1)
        }
      }
    }
    mesh(bone,mat,p,c,ix)
  }
  panel(shoulder,Array.from({length:8},(_,i)=>{
    const t=i/7
    return [.033-.006*t,.123*t,-.097-.017*t,.014+t*.153,.018,i]
  }),true)
  panel(wrist,Array.from({length:10},(_,i)=>{
    const t=i/9
    return [.027-.045*t,t*.016,.017-.157*t,.155-.108*t*t,.017,10-i]
  }),false)
  return (stroke,fold)=>{
    shoulder.rotation.x=-side*stroke
    shoulder.rotation.y=side*(.06-.18*fold)
    wrist.rotation.x=side*fold*.73
    wrist.rotation.y=-side*(.05+.47*fold)
  }
}

function bird(parent,mat,jay){
  const root=group(parent),body=group(root)
  const color=swatch(jay?0xab7961:0x332d2b)
  const cream=swatch(jay?0xe2ddcc:0x574b3f),dark=swatch(0x252327)
  loft(body,mat,[[-.128,-.003,0,0],[-.103,.004,.022,.023],[-.068,.011,.036,.034],
    [-.021,.001,.052,.044],[.025,0,.053,.043],[.066,.018,.036,.032],[.091,.033,0,0]],
    (i,u)=>tone(color,cream,i===1&&jay?.96:smooth(-.21,-.9,u)*.86))
  const head=group(body,.083,.045)
  oval(head,mat,0,0,0,.045,.04,.036,color)
  for(const s of [-1,1]){
    oval(head,mat,.012,.008,s*.031,.007,.006,.003,dark)
    if(jay)oval(head,mat,.021,-.013,s*.026,.016,.005,.004,swatch(0x2d2622))
  }
  loft(head,mat,[[.028,.002,.013,.012],[.057,-.001,.008,.009],[.085,-.004,0,0]],
    ()=>jay?dark:swatch(0xcc8d2a),10)
  const tail=group(body,-.087,.009)
  for(let i=-2;i<=2;i++){
    const feather=oval(tail,mat,-.063,0,i*.011,.083,.003,.013,shade(dark,1+.083*i))
    feather.rotation.y=i*.123
  }
  const flap=[-1,1].map(s=>flightFeathers(body,mat,s,jay))
  const size=jay?1:.817
  body.scale.setScalar(size)
  return {root,pose(path,t,elapsed){
    const {x:px,z:pz,dx,dz,length,high,arch}=path
    const cycle=elapsed*TAU*(jay?5.3:7.7)
    const glide=smooth(.3,.48,t)*(1-smooth(.53,.69,t))
    const stroke=mix(.96*sin(cycle)+.097,.16,glide)
    const climb=arch*PI*cos(t*PI)+.66*cos(t*TAU-.4)
    const base=mix(high,elevation(px,pz)+3.6,smooth(.7,1.5,t))
    root.position.set(px,base+arch*sin(PI*t)+.112*sin(t*TAU-.4)-.024*stroke,pz)
    root.rotation.y=-Math.atan2(dz,dx)
    body.rotation.z=Math.atan(climb/length)-.049+.051*cos(cycle)*(1-glide)
    body.rotation.x=.24*sin(t*TAU+.8)
    tail.rotation.z=.091-.067*stroke
    head.rotation.z=-body.rotation.z*.72
    for(const wing of flap)wing(stroke,(1-glide)*(.5+.5*cos(cycle-.3)))
  }}
}

function lineClear(x,z,dx,dz,length,obstacles,margin){
  return !obstacles.some(p=>{
    const a=p.x-x,b=p.z-z
    const t=max(0,min(length,a*dx+b*dz))
    return (a-dx*t)**2+(b-dz*t)**2<(p.r+margin)**2
  })
}

// The first straight run is only the encounter. Steer through gaps all the
// way to the outer belt of trees, looking ahead before committing each step.
function escapeRoute(path,hard,clearance){
  const step=1.5,heading=Math.atan2(path.dz,path.dx)
  let x=path.x+path.dx*path.length,z=path.z+path.dz*path.length
  let angle=heading
  const points=[{x,z,angle}]
  while(hypot(x,z)<radius+9.5){
    if(points.length>110)return null
    const nearby=hard.filter(p=>(p.x-x)**2+(p.z-z)**2<(p.r+clearance+step*2)**2)
    let next=null
    // Prefer a small change of course over a tight turn at the next trunk.
    for(const look of [step*2,step]){
      for(let i=0;i<=16;i++){
        const turn=Math.ceil(i/2)*.18*(i%2?-1:1)
        const a=angle+max(-.18,min(.18,heading-angle))+turn
        if(abs(a-heading)>1.45||abs(a-angle)>1.45)continue
        const dx=cos(a),dz=sin(a)
        if(!lineClear(x,z,dx,dz,look,nearby,clearance))continue
        next={x:x+step*dx,z:z+step*dz,angle:a}
        break
      }
      if(next)break
    }
    if(!next)return null
    points.push(next)
    x=next.x;z=next.z;angle=next.angle
  }
  const total=path.length+(points.length-1)*step
  // Keep distance and stride phase continuous. Turn the body gradually on
  // either side of a bend while keeping its centre on the checked segments.
  return {total,at(distance){
    const s=(distance-path.length)/step
    let px=path.x+path.dx*distance,pz=path.z+path.dz*distance
    if(s>=0){
      const i=min(floor(s),points.length-2),a=points[i],b=points[i+1]
      px=mix(a.x,b.x,s-i);pz=mix(a.z,b.z,s-i)
    }
    const i=max(0,floor(s+.5)),a=points[i],b=points[i+1]||a
    const yaw=mix(a.angle,b.angle,smooth(i-.5,i+.5,s))
    return {...path,x:px,z:pz,dx:cos(yaw),dz:sin(yaw)}
  }}
}

function approaching({x,z,dx,dz,length},u){
  return {x:x+dx*length*(1-u),z:z+dz*length*(1-u),dx:-dx,dz:-dz,length}
}

// Use the same bark contact and head-first dismount for both trees. A
// squirrel already on the trunk starts just before the downward run.
function trunkMotion(tree,seed,start,end,approach,path,rnd){
  const surface=climbingStem(tree,seed)
  const low=.68,high=2.24+.52*rnd(),rise=high-low
  const jump=.32,up=jump+rise/1.76,turnAt=up+.72,down=turnAt+.56+.22
  const leave=down+rise/1.42,duration=leave+jump
  const offset=approach?0:down-.38
  function at(elapsed){
    const time=offset+elapsed
    const turn=approach?smooth(turnAt,turnAt+.56,time):1
    const azimuth=mix(start,end,turn),out=time>=down
    const air=clip(max(jump-time,time-leave)/jump)
    const progress=out?clip((time-down)/(leave-down)):clip((time-jump)/(up-jump))
    const cycle=progress*5
    const effort=smooth(0,.09,progress)*smooth(1,.91,progress)
    const along=progress-.009*sin(TAU*cycle)*effort
    const h=low+rise*(out?1-along:along)+.055*sin(PI*turn)
    const point=surface(h,azimuth)
    const tangent=surface(h+.09,azimuth).sub(surface(h-.09,azimuth))
    const slope=Math.atan2(tangent.x*cos(azimuth)+tangent.z*sin(azimuth),tangent.y)
    const tilt=(PI*.5+slope)*(1-smooth(.03,.94,air))
    const leap=sin(PI*air)
    if(air>0){
      const {x,z}=out?path:approach
      point.lerp(new T.Vector3(x,elevation(x,z),z),air)
      point.y+=.21*leap
    }
    return {point,azimuth,tilt,turn,direction:Math.sign(end-start)||1,cycle,effort,leap,weight:smooth(1,.62,air)}
  }
  return {duration:duration-offset,at}
}

function trunkRun(tree,angle,length,hard,betweenTrees=false){
  const dx=cos(angle),dz=sin(angle),r=tree.r+.89
  const x=tree.x+dx*r,z=tree.z+dz*r
  if(!lineClear(x-.57*dx,z-.57*dz,dx,dz,length+(betweenTrees?1.14:.57),hard,.14))return
  if(hypot(x+dx*length,z+dz*length)>radius+3)return
  return {x,z,dx,dz,length}
}

// Measure from the player at the start of the encounter. Once underway the
// animal keeps its route even if the player walks towards it.
function squirrelRunFits(player,{x,z,dx,dz,length}){
  const [near,far]=crossings.squirrel.distance
  const a=x-player.x,b=z-player.z
  const t=max(0,min(length,-a*dx-b*dz))
  return hypot(a+t*dx,b+t*dz)>=near&&max(hypot(a,b),hypot(a+length*dx,b+length*dz))<=far
}

function squirrelClimb(world,player,trunks,hard,all,rnd,betweenTrees){
  const {x,z,y,yaw,pitch=0}=player
  const [near,far]=crossings.squirrel.distance
  const candidates=[]
  for(const tree of trunks){
    const dx=tree.x-x,dz=tree.z-z,d=hypot(dx,dz)
    if(d<near||d>far||tree.r<.18||tree.h<7||tree.growth?.broken)continue
    const side=dx*cos(yaw)+dz*sin(yaw),front=(dx*sin(yaw)-dz*cos(yaw))/d
    const central=front>=.81
    if(!central&&(!betweenTrees||front<.66))continue
    if(abs(Math.atan2(tree.y+1.25-y,d)-pitch)>.46)continue
    if(!lineClear(x,z,dx/d,dz/d,d-tree.r-.16,hard,.025))continue
    candidates.push({tree,side,central,score:abs(side)*.35+abs(d-(near+far)/2)*.24+rnd()})
  }
  candidates.sort((a,b)=>a.score-b.score)
  const runLength=5*strides.squirrel
  function trip(tree,start,end,approach,from){
    const path=trunkRun(tree,end,runLength,hard)
    if(!path||!squirrelRunFits(player,path))return
    const climb=trunkMotion(tree,world.seed,start,end,approach,path,rnd)
    if(from){
      const angle=start+PI
      const landing=approaching(approach,0)
      climb.descent=trunkMotion(from,world.seed,angle,angle,null,landing,rnd)
    }
    // A leaning trunk can carry the squirrel outside the band even when
    // its foot is inside it. Check the actual ascent, turn and descent.
    for(const motion of [climb,climb.descent]){
      if(!motion)continue
      for(let i=0;i<=24;i++){
        const {point}=motion.at(motion.duration*i/24)
        const d=hypot(point.x-x,point.z-z)
        if(d<near+.01||d>far-.01)return
      }
    }
    const route=escapeRoute(path,all,crossings.squirrel.clearance)
    if(route)return {path,route,climb:{...climb,approach}}
  }
  if(betweenTrees){
    // Use the line between the two stems for both jumps and the ground
    // run. Leave enough room after the roots for at least two bounds.
    for(const {tree:from,central} of candidates)for(const {tree} of candidates){
      if(!central||tree===from)continue
      const dx=from.x-tree.x,dz=from.z-tree.z,d=hypot(dx,dz)
      const length=d-from.r-tree.r-2*.89
      if(length<2*strides.squirrel||length>7)continue
      const start=Math.atan2(dz,dx)
      const approach=trunkRun(tree,start,length,hard,true)
      if(!approach||!squirrelRunFits(player,approach))continue
      // Keep the squirrel on the visible side of both trunks.
      const along=((x-tree.x)*dx+(z-tree.z)*dz)/d
      if(along<0||along>d)continue
      // Depart nearly across the player's view, clear of the first trunk.
      const cross=dx*(z-tree.z)-dz*(x-tree.x)
      const dir=Math.sign(cross)||1,toward=Math.atan2(abs(cross),along*d)
      for(const angle of [1.18,1.31,1.43,1.52]){
        const result=trip(tree,start,start+dir*(toward-angle),approach,from)
        if(result)return result
      }
    }
  }
  for(const {tree,side,central} of candidates){
    if(!central)continue
    const view=Math.atan2(z-tree.z,x-tree.x)
    for(const dir of side>0?[1,-1]:[-1,1])for(const angle of [1.29,1.41,1.17,1.5]){
      const start=view+dir*angle
      const approach=trunkRun(tree,start,runLength,hard)
      if(!approach||!squirrelRunFits(player,approach))continue
      for(const bend of [-.16,.13,-.07,.06,0]){
        const result=trip(tree,start,start+dir*bend,approach)
        if(result)return result
      }
    }
  }
}

// Prefer an opening between two foreground trees and a concealed start.
function crossing(world,obstacles,player,kind,rnd,tryClimb){
  const {x,z,yaw}=player,fX=sin(yaw),fZ=-cos(yaw)
  const roaming=kind!=='bird',squirrel=kind==='squirrel',small=squirrel||kind==='hare'
  const {clearance,height,distance:range,length:span}=crossings[kind]
  const candidates=p=>(x-p.x)**2+(z-p.z)**2<45*45
  const trunks=world.trees.filter(candidates)
  const all=roaming?[...world.trees,...world.rocks.filter(r=>r.r>(small?.1:.22)),...obstacles,{...sign,r:.49}]:world.trees
  const hard=roaming?all.filter(candidates):trunks
  // Only the escape planner needs this exclusion zone. Keep sight lines clear.
  if(squirrel)all.push({x,z,r:range[0]-clearance})
  if(tryClimb){
    const trip=squirrelClimb(world,player,trunks,hard,all,rnd,tryClimb==='pair')
    if(trip)return trip
  }
  const face=rnd()<.5?-1:1
  const paths=[]
  for(let i=0;i<96;i++){
    const distance=mix(...range,rnd()),length=mix(...span,rnd())
    const side=squirrel?0:(rnd()-.5)*5.8,heading=yaw+(rnd()-.5)*.8
    const dx=face*cos(heading),dz=face*sin(heading)
    // Centre a squirrel's straight run on the perpendicular from the player.
    if(squirrel&&hypot(distance,length*.5)>range[1])continue
    const X=x+distance*(squirrel?sin(heading):fX)-side*fZ-dx*length*.5
    const Z=z+distance*(squirrel?-cos(heading):fZ)+side*fX-dz*length*.5
    // The highest-detail stand continues beyond the walking boundary. Do
    // not route an animal across unmodelled ground on the far horizon.
    if(hypot(X,Z)>radius+10||hypot(X+dx*length,Z+dz*length)>radius+3)continue
    if(!lineClear(X,Z,dx,dz,length,hard,clearance))continue
    let visible=0,hidden=0,ceiling=-Infinity
    for(let j=0;j<=10;j++){
      const u=length*j*.1,px=X+dx*u,pz=Z+dz*u,d=hypot(px-x,pz-z)
      const floor=elevation(px,pz)
      ceiling=max(ceiling,floor)
      if(j===0||j>=3&&j<=7){
        const open=lineClear(x,z,(px-x)/d,(pz-z)/d,d,small?hard:trunks,.025)
        if(j===0){if(!open)hidden++;continue}
        if(!open||abs(Math.atan2(floor+height-player.y,d)-(player.pitch??0))>.50)continue
        let above=true
        for(let q=.17;q<=.87;q+=.18){
          if(elevation(mix(x,px,q),mix(z,pz,q))+.08>mix(player.y,floor+height,q)){above=false;break}
        }
        if(above)visible+=j===5?2:1
      }
    }
    const score=visible+hidden*1.17+length*.101-distance*.16
    if(visible>=2)paths.push({x:X,z:Z,dx,dz,length,score,high:ceiling+1.83+rnd()*.83,arch:.33+rnd()*.72})
  }
  paths.sort((a,b)=>b.score-a.score)
  for(const path of paths.slice(0,6)){
    const route=escapeRoute(path,all,clearance)
    if(route)return {path,route}
  }
  return null
}

function animalModel(parent,coat,name,autumn){
  if(name==='deer')return roe(parent,coat,autumn)
  if(name==='hare')return hare(parent,coat)
  if(name==='squirrel')return squirrel(parent,coat)
  return bird(parent,coat,name==='jay')
}

// Pose an isolated animal at a particular phase of its normal stride or flight.
export function animalStudy(scene,uniforms,name,phase,autumn,variation=0){
  const coat=surface(uniforms)
  coat.uniforms.visibility.value=1
  const model=animalModel(scene,coat,name,autumn)
  const stride=strides[name]
  const length=stride||18
  const t=stride?(phase+1)%1:phase===0?.5+variation:.2
  model.pose({x:0,z:0,dx:1,dz:0,length,high:0,arch:.65},t,phase/(name==='jay'?5.3:7.7))
  model.root.position.set(0,0,0)
  for(const part of model.root.children)if(part.material?.uniforms?.strength)part.visible=false
}

function poseEncounter({model,coat,path,route,speed,run,climb,delay,landing,takeoff,elapsed}){
  const distance=max(0,elapsed-delay)*speed
  if(elapsed<landing){
    model.pose({...approaching(climb.approach,0),grip:climb.descent.at(elapsed)},0,elapsed)
  }else if(elapsed<takeoff){
    const u=(elapsed-landing)/(takeoff-landing)
    model.pose(approaching(climb.approach,u),u,elapsed)
  }else if(elapsed<delay){
    model.pose({...path,grip:climb.at(elapsed-takeoff)},0,elapsed)
  }else model.pose(route.at(distance),distance/path.length,elapsed)
  // The last six metres lie entirely outside the walkable map.
  coat.uniforms.visibility.value=smooth(0,.141,elapsed/run)*smooth(0,6,route.total-distance)
}

// Arrival clocks count only time spent moving through the woods. The current
// crossing, once begun, continues if the player stops to watch. No player
// collision, picking target, sound cue, marker or reward is registered.
export function wildlife(scene,world,uniforms,obstacles=[],rand=random((world.seed^0x73c512ad)^floor(Math.random()*0x7fffffff))){
  // Seconds of walking. Give the first outing its own, shorter lead-in.
  const clocks=[
    {kind:'deer',left:mix(110,130,rand()),min:300,max:600},
    {kind:'hare',left:mix(60,90,rand()),min:180,max:360},
    {kind:'bird',left:mix(15,30,rand()),min:45,max:90},
    {kind:'squirrel',left:mix(35,50,rand()),min:105,max:150}
  ]
  let last=null
  const root=group(scene),models=new Map(),moving=new Map()
  root.name='Lesní zvěř'
  function show(kind,p,time,rnd,tryClimb){
    if(kind==='squirrel'&&tryClimb===undefined){
      const choice=rnd()
      tryClimb=choice<.35?'pair':choice<.7
    }
    const crossingPath=crossing(world,obstacles,p,kind,rnd,tryClimb)
    if(!crossingPath)return 0
    const {path,route,climb}=crossingPath
    const name=kind==='bird'?(rnd()<.58?'jay':'blackbird'):kind
    if(!models.has(name)){
      const coat=surface(uniforms)
      const model=animalModel(root,coat,name,clip((world.month-8)/3))
      model.root.name=name;models.set(name,{model,coat})
    }
    const {model,coat}=models.get(name)
    model.root.visible=true;coat.uniforms.visibility.value=0
    const speed=mix(...crossings[kind].speed,rnd())
    const run=path.length/speed
    const pace=kind==='squirrel'?1.15:1
    const landing=climb?.descent?.duration??0
    const approachTime=climb?climb.approach.length/speed:0
    const takeoff=landing+approachTime
    const delay=climb?takeoff+climb.duration:0
    const active={model,coat,path,route,speed,run,climb,delay,pace,landing,takeoff,elapsed:0}
    moving.set(kind,active)
    poseEncounter(active)
    last={x:p.x,z:p.z,time}
    return (delay+run)/pace
  }
  return {
    move(player,time,paused=false){
      const dt=last?time-last.time:0
      const walking=last&&(player.x-last.x)**2+(player.z-last.z)**2>1e-10
      last={x:player.x,z:player.z,time}
      if(player.photo||paused||dt<=0||dt>.35)return
      if(walking)for(const clock of clocks)clock.left-=dt
      let crossingNow=false
      for(const [kind,active] of moving){
        active.elapsed+=dt*active.pace
        if(active.elapsed>=active.delay+active.route.total/active.speed){
          active.model.root.visible=false
          moving.delete(kind)
          continue
        }
        if(active.elapsed<active.delay+active.run)crossingNow=true
        poseEncounter(active)
      }
      if(walking&&!crossingNow){
        for(const clock of clocks){
          if(clock.left>0||moving.has(clock.kind))continue
          // A blocked crossing gets a short retry instead of losing the
          // encounter for a full interval. Only one animal crosses at once.
          if(show(clock.kind,player,time,rand)){
            clock.left=mix(clock.min,clock.max,rand())
            break
          }
          clock.left=2+rand()*2
        }
      }
    },
    preview(kind,player,time,climb=false){
      if(!clocks.some(clock=>clock.kind===kind))return 0
      for(const {model} of moving.values())model.root.visible=false
      moving.clear()
      return show(kind,player,time,random(world.seed^crossings[kind].salt),kind==='squirrel'&&climb)
    },
    dispose(){
      scene.remove(root)
      const materials=new Set()
      root.traverse(m=>{m.geometry?.dispose();if(m.material)materials.add(m.material)})
      for(const m of materials)m.dispose()
      models.clear();moving.clear()
    }
  }
}
