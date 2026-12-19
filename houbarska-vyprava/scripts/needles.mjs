// A radial sector of one shoot, from the woody axis to the ends of the
// needles. Several different sectors meet on a 3D twig in conifers.js.
// Regenerate with node scripts/needles.mjs (cwebp on PATH).
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {random} from '../dist/ecology.js'

const {min,max,ceil,floor,hypot,sin,cos}=Math
const w=512,h=192,W=w*4,H=h*4
const out=Buffer.alloc(W*H*4)
const rnd=random(17093)
const mix=(a,b,t)=>a+(b-a)*t
const tint=(c,k)=>c.map(v=>v*k)
function sector(tile){
  const pine=tile>=8,ox=(tile%4)*w,oy=floor(tile/4)*h
  // Local coordinates grow outwards from the bottom rim of a cell.
  function stroke(x,y,u,v,r,s,c,bright=0){
    const dx=u-x,dy=v-y,len=hypot(dx,dy)
    const n=ceil(len*1.35)
    for(let i=0;i<=n;i++){
      const t=i/n,X=x+dx*t,Y=y+dy*t,R=mix(r,s,t)
      const k=(.93+.13*rnd())*(1+bright*t)
      for(let j=max(1,floor(Y-R));j<=min(h-3,Y+R+1);j++){
        for(let l=max(2,floor(X-R));l<=min(w-3,X+R+1);l++){
          const a=min(1,R+.47-hypot(l-X,j-Y))
          if(a<=0)continue
          const p=((oy+h-1-j)*W+ox+l)*4
          const old=out[p+3]/255,b=a+old*(1-a)
          for(let m=0;m<3;m++)out[p+m]=min(255,mix(out[p+m],k*c[m],a/b))
          out[p+3]=255*b
        }
      }
    }
  }
  const warm=rnd(),wood=[99+22*warm,70+14*warm,43+18*warm]
  const green=pine?[62+19*warm,83+20*warm,48+6*warm]:[58+21*warm,80+23*warm,37+10*warm]
  function blade(x,y,angle,l,r,col){
    const endX=x+l*cos(angle),endY=y+l*sin(angle)
    if(endX>w-11||endY>h-9||endX<7)return
    const bend=(rnd()-.55)*l*(pine?.17:.077)
    const X=(x+endX)*.5-sin(angle)*bend,Y=(y+endY)*.5+cos(angle)*bend
    stroke(x,y,X,Y,r,r*.79,col,.11)
    stroke(X,Y,endX,endY,r*.81,.18,tint(col,1.11),.195)
  }
  // Draw overlapping generations in depth order. Paired, longer pine
  // needles leave an exposed section of orange-grey bark at their base.
  const start=pine?66+rnd()*89:13,stop=pine?407:445
  const spread=pine?1.18:.87,phase=rnd()*6.28
  for(let layer=0;layer<3;layer++){
    const count=pine?52:118
    if(layer===1){
      stroke(6,7,stop+18,7,10,5,wood)
      stroke(8,10,stop+14,9,3,1,tint(wood,1.21))
      for(let j=12;j<stop;j+=3+rnd()*15){
        stroke(j,5,j+8,12+rnd()*5,3,1,tint(wood,.51+.83*rnd()))
      }
    }
    // Smaller buds break away from the stem. Fill the space between the
    // old whorl and the new tip without making the individual needles fat.
    if(layer!==1){
      const count=pine?2:3+tile%2
      for(let j=0;j<count;j++){
        const x=(pine?105:10)+(j+.64*rnd())*(pine?255:357)/count
        const reach=(pine?46:96)+rnd()*(pine?29:51)
        const advance=(pine?28:40)+rnd()*55
        const u=x+advance
        stroke(x,6,u,reach,3.8,1.52,tint(wood,.79))
        const size=pine?39:65
        for(let i=0;i<size;i++){
          const f=.04+.96*rnd(),dx=mix(x,u,f),dy=mix(6,reach,f)
          const b=Math.atan2(reach-6,advance)+(i%2?1:-1)*(.46+.89*rnd())*(1.-.53*f)
          const intensity=(.59+.42*rnd()+.26*f)*(layer===0?.81:1.04)
          const length=pine?64+60*rnd():22+26*rnd()
          blade(dx,dy,b,length,pine?1.32:1.53,tint(green,intensity))
          if(pine)blade(dx,dy,b+.07+.23*rnd(),length*(.83+.18*rnd()),1.04,tint(green,intensity*.86))
        }
      }
    }
    if(!pine){
      // A comb of short secondary twigs, each with its own terminal bud.
      for(let j=0;j<2+tile%3;j++){
        const x=16+92*j+52*rnd(),l=68+75*rnd(),a=.56+.57*rnd()
        const u=x+l*cos(a),v=8+l*sin(a)
        stroke(x,8,u,v,3.8,1.6,tint(wood,.67))
        for(let k=0;k<37;k++){
          const f=rnd(),dir=a+(k%2?1:-1)*(.46+rnd()*.85)*(1-.55*f)
          const light=.59+layer*.21+rnd()*.48
          blade(mix(x,u,f),mix(8,v,f),dir,20+32*rnd(),.95+.89*rnd(),tint(green,light))
        }
        stroke(u-3,v-1,u+4,v+4,2.1,1.3,wood)
      }
    }
    for(let i=0;i<count;i++){
      const f=rnd(),x=mix(start,stop,f),y=8+6*rnd()
      const a=(1.61-.97*f)+spread*(rnd()-.54)+.13*sin(phase+20*f)
      const size=(pine?68+110*rnd():36+61*rnd())*(.87+.13*sin(f*16+phase))
      const gain=(.43+layer*.21+.69*rnd())*(.87+.23*f)
      const c=tint(green,gain)
      const r=pine?.87+rnd()*.62:1.16+rnd()*.81
      blade(x,y,a,size,r,c)
      if(pine)blade(x,y,a+.045+.28*rnd(),size*(.84+.23*rnd()),r*.88,tint(c,.86+.18*rnd()))
    }
  }
}
for(let i=0;i<16;i++)sector(i)
const header=Buffer.from('P7\nWIDTH '+W+'\nHEIGHT '+H+'\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n')
const target=fileURLToPath(new URL('../dist/art/letorosty.webp',import.meta.url))
execFileSync('cwebp',['-quiet','-q','93','-alpha_q','96','-m','5','-mt','-o',target,'--','-'],{input:Buffer.concat([header,out])})
