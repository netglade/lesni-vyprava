// Sculpt each glove as a single smooth field in millimetres. Surface nets share
// vertices between adjacent fingers, so neither seams nor end caps open on grip.
import {writeFileSync} from 'node:fs'
import {BufferGeometry,Float32BufferAttribute} from 'three'
const {sqrt,cos,sin,abs,max,min,floor,ceil,exp}=Math
const clip=x=>max(0,min(1,x))
const ramp=(a,b,x)=>{const u=clip((x-a)/(b-a));return u*u*(3-2*u)}
const mix=(a,b,t)=>a+(b-a)*t

function sculpt(left){
  const cell=1.12,lo=left?[-159,-46,-100]:[-9,-46,-66]
  const dims=[177,110,171].map(d=>ceil(d/cell))
  const [nx,ny,nz]=dims,step=[1,nx,nx*ny],N=nx*ny*nz
  const field=new Float32Array(N).fill(100)
  function shape(a,b,axes,k){
    const v=[0,1,2].map(j=>(b[j]-a[j])/axes[j])
    const r2=v[0]**2+v[1]**2+v[2]**2||1
    const radius=max(a[3],b[3])+k+4
    const low=axes.map((s,i)=>max(0,floor((min(a[i],b[i])-lo[i]-radius*s)/cell)))
    const high=axes.map((s,i)=>min(dims[i]-1,ceil((max(a[i],b[i])-lo[i]+radius*s)/cell)))
    for(let z=low[2];z<=high[2];z++)for(let y=low[1];y<=high[1];y++){
      const Z=(lo[2]+z*cell-a[2])/axes[2],Y=(lo[1]+y*cell-a[1])/axes[1]
      for(let x=low[0],i=x+nx*(y+ny*z);x<=high[0];x++,i++){
        const X=(lo[0]+x*cell-a[0])/axes[0]
        const t=clip((X*v[0]+Y*v[1]+Z*v[2])/r2)
        const d=sqrt((X-t*v[0])**2+(Y-t*v[1])**2+(Z-t*v[2])**2)-mix(a[3],b[3],t)
        const h=max(k-abs(d-field[i]),0)
        field[i]=min(d,field[i])-.25*h*h/k
      }
    }
  }
  const chain=(points,k,axes=[1,1,1])=>{
    for(let i=1;i<points.length;i++)shape(points[i-1],points[i],axes,i===1?k:2.1)
  }
  if(left){
    // Supporting hand, palm down. Thumb and index oppose one another. The
    // other fingers tuck progressively further under the metacarpals.
    chain([[-113,18,43,20],[-102,16,30,23],[-81,11,8,27],[-64,8,-9,24],[-54,7,-17,17]],8,[1,.72,1.22])
    chain([[-93,14,30,15],[-69,9,29,18],[-52,7,30,13]],10,[1,.92,1])
    chain([[-74,11,-7,11],[-48,8,-22,11],[-27,6,-29,10.3],[-6,3,-28,9.3],[9,0,-24,8.6],[14,-3,-20,7.2]],7)
    chain([[-79,9,-25,11],[-58,9,-39,10.8],[-36,4,-47,10],[-17,-4,-44,9],[-8,-10,-35,7.9]],7)
    chain([[-86,9,-26,10],[-71,5,-47,10],[-52,-3,-59,9.5],[-38,-15,-53,8.6],[-35,-21,-44,7.8]],6)
    chain([[-97,10,-16,10],[-88,4,-39,9.4],[-76,-5,-56,8.6],[-67,-14,-56,8],[-62,-20,-49,7]],6)
    chain([[-83,11,32,15],[-61,9,36,16.3],[-42,6,38,14.4],[-26,6,36,12.1],[-17,5,34,12.8],[-5,1,31,11.7],[5,-4,25,10.4],[9,-5,23,7.9]],8,[1,.97,1])
  }else{
    // Palm cupped around the tapered walnut handle, with a shorter little
    // finger, four distinct proximal folds and a thumb lying across the index.
    chain([[106,23,-6,19],[98,22,-14,22],[78,19,-19,26],[54,17,-21,23],[29,14,-19,16]],7,[1,1.13,.77])
    chain([[89,27,-7,17],[68,27,0,17],[43,23,2,13],[25,20,1,11]],9,[1,1,.97])
    const joints=[
      [[24,16,-14,11],[24,3,-19,11.4],[20,-14,-14,10.8],[17,-20,1,10.2],[15,-14,15,10.1],[15,0,20,9.8],[18,10,19,8.7]],
      [[44,14,-21,12],[43,-6,-22,11.2],[41,-20,-10,11.8],[39,-22,7,10.7],[36,-11,19,10.7],[36,5,20,10.2],[37,12,17,8.9]],
      [[65,14,-20,11],[64,-8,-21,11],[60,-23,-9,11],[59,-23,7,10.7],[57,-14,19,10.1],[56,0,20,10.2],[56,11,18,9]],
      [[81,12,-16,10.5],[82,-8,-18,10],[81,-22,-9,9.8],[79,-25,4,9.6],[77,-18,16,9.6],[75,-6,21,9.2],[74,6,20,8.1]]
    ]
    for(const points of joints)chain(points,7)
    chain([[88,29,-5,16],[75,30,10,18],[62,29,23,16.9],[49,26,31,15.2],[36,20,35,13.2],[29,13,38,12.4],[24,4,38,11],[23,-2,36,9.8]],9)
  }
  // Controlled folds where the soft leather compresses over a joint.
  for(let i=0;i<N;i++){
    if(abs(field[i])>3)continue
    const x=lo[0]+cell*(i%nx),y=lo[1]+cell*(floor(i/nx)%ny),z=lo[2]+cell*floor(i/(nx*ny))
    const along=left?x+.32*z+.19*y:z+.30*y+.175*x
    const ph=along*.81+.84*sin(x*.37+z*.11)+sin(y*.42)*.48
    const flex=left?.26+.78*ramp(-65,-32,x):.27+.73*ramp(18,1,y)
    field[i]+=flex*(.48*max(0,cos(ph))**3-.16*sin(ph)+.12*sin(2.15*ph))
    field[i]+=.15*sin(x*.44+y*.71)*cos(z*.36+x*.27)+.14*cos(.35*y-.43*z)
  }
  // A crease can pinch off a single sample in the space between two
  // fingertips. Fill enclosed one-cell bubbles before extracting the skin.
  for(let i=step[2];i<N-step[2];i++){
    if(abs(field[i])>2)continue
    const inside=field[i]<0
    if(step.every(d=>(field[i-d]<0)!==inside&&(field[i+d]<0)!==inside)){
      field[i]=step.reduce((a,d)=>a+field[i-d]+field[i+d],0)/6
    }
  }
  const p=[],indices=[],ids=new Int32Array(N).fill(-1)
  const corner=[0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1]
  const edges=[]
  for(let i=0;i<8;i++)for(let axis=0;axis<3;axis++)if(!(i&(1<<axis)))edges.push([i,i+(1<<axis),axis])
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
    const i=x+y*nx+z*nx*ny
    if(abs(field[i])>3.7)continue
    let mask=0
    for(let k=0;k<8;k++)if(field[i+corner[k]]<0)mask|=1<<k
    if(!mask||mask===255)continue
    const pt=[0,0,0];let n=0
    for(const [a,b,axis] of edges){
      const f=field[i+corner[a]],g=field[i+corner[b]]
      if((f<0)===(g<0))continue
      pt[0]+=a&1;pt[1]+=(a>>1)&1;pt[2]+=a>>2
      pt[axis]+=f/(f-g);n++
    }
    const a=ids[i]=p.length/3
    p.push(lo[0]+cell*(x+pt[0]/n),lo[1]+cell*(y+pt[1]/n),lo[2]+cell*(z+pt[2]/n))
    for(let axis=0;axis<3;axis++){
      if((field[i]<0)===(field[i+step[axis]]<0))continue
      const u=step[(axis+1)%3],v=step[(axis+2)%3],b=ids[i-u],c=ids[i-u-v],d=ids[i-v]
      if(min(b,c,d)<0)throw Error('Open boundary at '+[x,y,z])
      if(field[i]<0)indices.push(a,b,d,b,c,d)
      else indices.push(a,d,b,b,d,c)
    }
  }
  if(p.length/3>65535)throw Error('32-bit indices required')
  const g=new BufferGeometry()
  g.setIndex(indices);g.setAttribute('position',new Float32BufferAttribute(p,3))
  const colors=[],v=g.attributes.position.array
  const sums=new Float32Array(v.length),count=new Int32Array(v.length/3)
  for(const amount of [.49,.36]){
    sums.fill(0);count.fill(0)
    for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){
      const a=indices[i+k],b=indices[i+(k+1)%3]
      for(let j=0;j<3;j++)sums[3*a+j]+=v[b*3+j]
      count[a]++
    }
    for(let i=0;i<v.length;i++)v[i]=mix(v[i],sums[i]/count[floor(i/3)],amount)
  }
  g.computeVertexNormals()
  const normals=g.attributes.normal.array
  for(let i=0;i<v.length;i+=3){
    const x=v[i],y=v[i+1],z=v[i+2]
    let occlusion=0
    // Sample the field in shells around the surface normal. Deep seams
    // darken even on a diffuse overcast day.
    for(const length of [2.4,6,12,23]){
      const q=[0,1,2].map(j=>Math.round((v[i+j]-lo[j]+normals[i+j]*length)/cell))
      const d=field[q[0]+nx*(q[1]+q[2]*ny)]??100
      occlusion+=clip(1-d/length)
    }
    const thumb=left?ramp(16,26,z)*ramp(-85,-57,x):ramp(24,33,z)*ramp(-6,4,y)
    const panel=left?y-6+sin(x*.081)*2.1-.1*(x+35):y-24+.28*(42-x)+.017*max(0,51-x)**2+1.4*sin(x*.11)
    const seam=thumb*exp(-panel*panel*.85)
    const hem=thumb*exp(-((panel-1.42)**2)*.99)*ramp(-.48,.06,cos(x*1.82))
    const toe=left?ramp(-21,7,x):ramp(4,-21,y)
    const nap=.074*sin(x*.21-.06*z)*sin(z*.145+.17*y)+.053*cos(x*.42+y*.25)*sin(z*.133)
    const light=(1.11+nap)*(1.-.205*occlusion)*(1.-.31*toe)*(1.-.48*seam+.78*hem)
    const reinforcement=thumb*ramp(-.4,.7,panel)
    const outer=left?0:ramp(12,23,z)*(1-ramp(6,23,y))*(1-thumb)
    const edge=(x-12.1+y*.048+sin(y*.17)*.65)/20.3
    const thread=outer*max(0,cos(edge*6.283))**17*max(0,cos(y*1.83))**2
    colors.push(light*(1.02-.25*reinforcement+.55*thread),light*(1.-.22*reinforcement+.55*thread),light*(.97-.19*reinforcement+.41*thread))
  }
  const header=new Uint32Array([v.length/3,indices.length])
  const xy=Int16Array.from(v,x=>Math.round(x*100))
  const rgb=Uint8Array.from(colors,x=>max(0,min(255,Math.round(x*171))))
  const out=[header,xy,rgb,new Uint8Array((4-(xy.byteLength+rgb.length)%4)%4),new Uint16Array(indices)]
  console.log(left?'Levá':'Pravá',header[0],'vrcholů,',indices.length/3,'trojúhelníků')
  return Buffer.concat(out.map(a=>Buffer.from(a.buffer)))
}
writeFileSync(new URL('../dist/art/hands.bin',import.meta.url),Buffer.concat([sculpt(false),sculpt(true)]))
