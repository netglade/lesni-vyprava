// Repack the photographic sources and bake the forked birch shoots.
// Run with node scripts/foliage.mjs (ffmpeg and cwebp on PATH).
import {execFileSync as run} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {random} from '../dist/ecology.js'
const src=fileURLToPath(new URL('./foliage/',import.meta.url))
const art=fileURLToPath(new URL('../dist/art/',import.meta.url))
const cell=768,size=4*cell,padding=10,side=cell-2*padding
const out=Buffer.alloc(size*size*4)
function pixels(name,n=side,filter='',format='rgba'){
  return run('ffmpeg',['-v','error','-i',name,'-vf',filter+'scale='+n+':'+n+':flags=lanczos','-pix_fmt',format,'-f','rawvideo','-'],{maxBuffer:48e6})
}
function insert(tile,data,n=side){
  const inset=(cell-n)/2,x=(tile%4)*cell+inset,y=Math.floor(tile/4)*cell+inset
  if(data.length!==4*n*n)throw Error('Chybná velikost '+tile)
  for(let j=0;j<n;j++)data.copy(out,4*((y+j)*size+x),j*4*n,(j+1)*4*n)
  let a=0,avg=[0,0,0]
  for(let j=0;j<data.length;j+=4){
    const t=data[j+3]/255
    a+=t
    for(let i=0;i<3;i++)avg[i]+=data[i+j]*t
  }
  console.log(tile,'coverage',Math.round(100*a/n/n),avg.map(v=>Math.round(v/a)))
}
for(let i=0;i<8;i++){
  if(i===3)continue
  const filter='format=rgba,crop=iw/2:ih/2:'+(i%2?'iw/2':'0')+':'+(i%4>1?'ih/2':'0')+','
  insert(i,pixels(i>=4?src+'listnace.png':art+'vetve.webp',side,filter))
}
for(const [i,name] of ['TT_fichte.png','TT7040428-01.PNG','pine_branch.png'].entries()){
  insert(10+i,pixels(src+name,side,'transpose=clock,'))
}
// A real toothed blade supplies the fine colour mottling. Reparameterize
// both halves about the midrib to give silver birch its broad shoulders,
// double teeth, attenuated point and relatively long petiole.
function scanned(set){
  const f=src+'LeafSet0'+set+'_2K-JPG_'
  const rgba=pixels(f+'Color.jpg',cell),mask=pixels(f+'Opacity.jpg',cell,'','gray')
  for(let i=0;i<mask.length;i++)rgba[i*4+3]=mask[i]
  return rgba
}
const source=scanned(14)
// The scans are loose arrangements, not a regular grid. Recover whole leaves
// before cutting the sheet so an oak lobe can cross its original cell boundary.
function alignLeaves(rgba,rows){
  const {min,max,round,floor,cos,sin,abs}=Math
  const w=cell/3,h=cell/rows,labels=new Uint32Array(cell*cell),queue=new Uint32Array(cell*cell)
  const sheet=Buffer.alloc(rgba.length),occupied=new Set()
  let id=0
  for(let first=0;first<labels.length;first++){
    if(labels[first]||rgba[first*4+3]<32)continue
    labels[first]=++id;queue[0]=first
    let count=1,cx=0,cy=0,foot=-1,left=cell,right=0
    for(let i=0;i<count;i++){
      const p=queue[i],x=p%cell,y=floor(p/cell)
      cx+=x;cy+=y
      if(rgba[p*4+3]>=115&&y>=foot){
        if(y>foot){foot=y;left=right=x}
        left=min(left,x);right=max(right,x)
      }
      for(let v=max(0,y-1);v<=min(cell-1,y+1);v++)for(let u=max(0,x-1);u<=min(cell-1,x+1);u++){
        const q=v*cell+u
        if(labels[q]||rgba[q*4+3]<32)continue
        labels[q]=id;queue[count++]=q
      }
    }
    if(count<.05*w*h)continue
    cx/=count;cy/=count
    const col=floor(cx/w),row=floor(cy/h),slot=3*row+col
    if(foot<0||occupied.has(slot))throw Error('Nejednoznačná poloha listu '+slot)
    occupied.add(slot)
    // Pivot about the cut petiole. Prefer a naturally upright blade, allowing
    // a small turn to fit asymmetric lobes without stretching the photograph.
    const root=(left+right)*.5
    // A chipped stem can have two separate teeth at the very bottom.
    // Anchor the midrib on solid tissue just above that notch.
    while(foot>cy&&rgba[4*(foot*cell+round(root))+3]<144)foot--
    const upright=Math.atan2(root-cx,foot-cy)
    let best=0,angle=0,scale=1
    for(let step=-12;step<=12;step++){
      const a=step*Math.PI/180,c=cos(a),s=sin(a)
      let span=0,length=0
      for(let i=0;i<count;i++){
        const x=queue[i]%cell-root,y=floor(queue[i]/cell)-foot
        span=max(span,abs(c*x-s*y))
        length=max(length,-s*x-c*y)
      }
      const fit=min((w*.5-8)/span,(h*.983-8)/length),score=fit*(1-.18*abs(a-upright))
      if(score>best){best=score;scale=fit;angle=a}
    }
    // Inverse mapping with alpha-weighted bilinear filtering. The stem is
    // anchored at (.5,.017) in the bottom-up UV frame used by the game.
    const c=cos(angle)/scale,s=sin(angle)/scale
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const dx=i+.5-w*.5,dy=j+.5-h*.983
      const x=root+dx*c+dy*s,y=foot-dx*s+dy*c
      const u=floor(x),v=floor(y),fx=x-u,fy=y-v
      if(u<0||v<0||u>=cell-1||v>=cell-1)continue
      let alpha=0,r=0,g=0,b=0
      for(let t=0;t<2;t++)for(let k=0;k<2;k++){
        const p=(v+t)*cell+u+k
        if(labels[p]!==id)continue
        const a=rgba[p*4+3]*(k?fx:1-fx)*(t?fy:1-fy)
        alpha+=a;r+=a*rgba[p*4];g+=a*rgba[p*4+1];b+=a*rgba[p*4+2]
      }
      if(alpha<.5)continue
      const p=((row*h+j)*cell+col*w+i)*4
      sheet[p]=round(r/alpha);sheet[p+1]=round(g/alpha);sheet[p+2]=round(b/alpha);sheet[p+3]=round(alpha)
    }
  }
  if(occupied.size!==rows*3)throw Error('Chybí list ve zdrojovém atlasu')
  return sheet
}
insert(14,alignLeaves(scanned(16),2),cell)
insert(15,alignLeaves(scanned(24),3),cell)
const {min,max,sin,cos,abs,round,floor,hypot}=Math
function twigAtlas(tile){
  const data=Buffer.alloc(cell*cell*4),rnd=random(33*tile+199),grit=random(17*tile+89)
  const aspect=tile===13?1.5:1.88,w=cell,h=cell/aspect
  function fill(x,y,c,alpha=1){
    const i=4*(y*cell+x)
    if(x<0||x>=w||y<0||y>=cell)return
    const a=data[i+3]/255*(1-alpha),sum=a+alpha
    for(let k=0;k<3;k++)data[i+k]=max(0,min(255,(data[i+k]*a+c[k]*alpha)/sum))
    data[i+3]=round(255*sum)
  }
  function line(a,b,r,c){
    const dx=b[0]-a[0],dy=b[1]-a[1],n=max(1,Math.ceil(hypot(dx,dy)*1.5))
    for(let j=0;j<=n;j++){
      const x=a[0]+j*dx/n,y=(a[1]+j*dy/n)*aspect
      for(let u=floor(x-r);u<=x+r+1;u++)for(let v=floor(y-r*aspect);v<=y+r*aspect+1;v++){
        const d=hypot(u-x,(v-y)/aspect)
        if(d<r+.4)fill(u,v,c,min(1,r+.4-d))
      }
    }
  }
  function blade(b,a,l,m,gain,idx,curve){
    const dx=cos(a),dy=sin(a),pet=.238*l
    const origin=[b[0]+dx*pet,b[1]+dy*pet]
    line(b,origin,max(.52,l*.009),[117,115,55])
    const length=l-pet,span=length*m
    const tint=.83+.24*rnd(),mid=rnd()*.11+.257
    const bounds=length*1.12,x0=origin[0],y0=origin[1]
    for(let x=floor(x0-bounds);x<x0+bounds;x++)for(let y=floor((y0-bounds)*aspect);y<(y0+bounds)*aspect;y++){
      const p=x-x0,q=y/aspect-y0,t=(p*dx+q*dy)/length
      if(t<0||t>=1)continue
      const side=(q*dx-p*dy)/span-curve*t*t
      const s=abs(side),v=(t+.16*s)*10.7+idx*.7+.7*side
      const teeth=.088*(v-floor(v))+.042*(v*3-floor(v*3))
      const half=t<mid?Math.sqrt(1-(1-t/mid)**1.54):((1-t)/(1-mid))**.93*(1+.088*sin(t*7.7+idx*.32))
      const notch=idx%3===2&&side<0?.21*max(0,1-abs(t-.39)/.043):0
      if(s>half*(1-teeth-notch))continue
      const sx=floor((idx%3+.5+side*.248)*cell/3)
      const sy=floor((floor(idx/3)+.836-.702*t)*cell/2)
      const i=(sx+sy*cell)*4
      const vein=abs((t-s*.27)*6.7-round((t-s*.27)*6.7))
      const grain=(source[i+1]-166)*.91+13*(grit()-.5)+3.6*sin(s*9.1+t*10.4+idx)
      const rib=s<.032*(1-t)?48:vein<.046?16:0
      const light=gain*(1-.12*s+.23*side+.07*sin(t*16+side*5)+.073*sin(21*t+idx)*side)
      fill(x,y,[(86*tint+grain+rib)*light,(121+grain+rib)*light,(48+grain+rib)*light])
    }
  }
  if(tile===13){
    for(let i=0;i<6;i++)blade([(i%3+.5)*cell/3,(floor(i/3)+.983)*h/2],-Math.PI/2,h*.46,.433+.049*rnd(),.98+.35*rnd(),i,(rnd()-.5)*.24)
    // A small fully opaque bark swatch for the 3D shoots below the canopy.
    for(let j=cell-18;j<cell-2;j++)for(let i=2;i<18;i++)fill(i,j,[99,71,48])
    return data
  }
  const sparse=tile===3,leaves=[]
  function stem(x,y,dx,dy,bow,n,r,primary){
    const start=[x,y],phase=rnd()*6,sign=rnd()<.5?-1:1
    let prev=start
    for(let i=1;i<=n;i++){
      const t=i/n,s=4*t*(1-t),u=sin(i*1.3+phase)
      const p=[x+dx*t+u*3,y+dy*t+s*bow+u*2]
      const side=(primary?i%4>1:i%2)?sign:-sign,az=Math.atan2(p[1]-prev[1],p[0]-prev[0])
      line(prev,p,.62+r*(1-t),[79+16*t,59+16*t,37+10*t])
      if(primary&&i<=n-3&&i>1&&(i%2===0||i===3||i===7||i===9)){
        const len=(.21+.225*rnd())*w*(1.-.52*t)
        const sy=side*min(h*(.18+.16*rnd()),side>0?h*.84-p[1]:p[1]-h*.16)
        stem(...p,len,sy,sy*(.15+.16*rnd()),4+floor(3*rnd()),1.13,false)
      }
      if(!primary||i>2){
        const angle=i===n?az*.48:az*.46+side*(.52+.99*rnd())
        const size=w*(sparse?.078+.041*rnd():.078+.053*rnd())
        const wt=.245+.21*rnd()
        leaves.push([p,angle,size,wt,.65+.60*rnd()+.09*t,floor(rnd()*6),(rnd()-.5)*.47])
        if(!sparse&&rnd()<.29)leaves.push([p,-angle*.74,size*.87,.24+.17*rnd(),.64+.44*rnd(),floor(rnd()*6),(rnd()-.5)*.54])
      }
      prev=p
    }
  }
  stem(1,h*.5,w*.845,(rnd()-.5)*h*.29,(rnd()-.5)*h*.23,sparse?10:13,2.1,true)
  
  for(const args of leaves)blade(...args)
  return data
}
for(const tile of [3,8,9,13])insert(tile,twigAtlas(tile),cell)
const header=Buffer.from('P7\nWIDTH '+size+'\nHEIGHT '+size+'\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n')
run('cwebp',['-quiet','-q','91','-alpha_q','91','-m','5','-mt','-o',art+'listovi.webp','--','-'],{input:Buffer.concat([header,out])})
