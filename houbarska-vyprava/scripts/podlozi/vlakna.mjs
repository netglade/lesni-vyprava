// Bake a seamless square of fallen needles, including shadows of successive
// layers on previous ones. Alpha selects the loose, most recent needles.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {random} from '../../dist/ecology.js'
const {cos,sin,PI,floor,ceil,min,max,abs,sqrt}=Math
const n=2048,mask=n-1,tex=Buffer.alloc(n*n*4)
const rnd=random(37804),tau=PI*2
const sat=x=>min(1,max(0,x))
const byte=x=>min(255,max(0,x))
const tints=[
  [87,50,29],[115,68,31],[136,81,39],[155,103,54],
  [196,147,80],[148,100,45],[116,76,45],[114,86,57],
  [91,59,39],[99,79,49],[120,97,36],[152,87,43],[85,78,40]]
for(let i=0;i<tex.length;i+=4){
  const k=.48+rnd()*.79
  tex[i]=62*k;tex[i+1]=39*k;tex[i+2]=25*k;tex[i+3]=28
}
function line(x,z,az,l,r,b,hue,gain,fresh,chip){
  const dx=cos(az),dz=sin(az),light=.35+.33*dx-.2*dz
  const incline=2*rnd()-1,phase=rnd()*tau
  const shadow=chip?2.36:1.55,span=ceil(r+abs(b)+shadow*2+2)
  const width=ceil(abs(dx*l))+span,height=ceil(abs(dz*l))+span
  const x0=floor(x)-(dx>0?span:width),z0=floor(z)-(dz>0?span:height)
  for(let j=z0;j<z0+height+span;j++){
    // Scan a local slice of the exact quadratic arc, wrapping the borders.
    const A=j-z
    let lo=x0,hi=x0+width+span
    if(abs(dz)>.12){
      lo=max(lo,floor(x+A*dx/dz-span/abs(dz)))
      hi=min(hi,ceil(x+A*dx/dz+span/abs(dz)))
    }
    for(let i=lo;i<hi;i++){
      const B=i-x,t=(B*dx+A*dz)/l
      if(t<-.035||t>1.038)continue
      const d=A*dx-B*dz-4*b*t*(1-t)
      const radius=r*(chip?.44+.49*sin(PI*t)+.18*sin(phase+23*t):.82+.19*sin(PI*t)-.54*t**5)
      const edge=abs(d)-radius
      const p=4*((j&mask)*n+(i&mask))
      const a=sat(.58-edge)*sat(1+l*min(t,1-t))
      if(a<=0){
        const shade=sat(1-(abs(d-.8)-radius)/(shadow*1.94))
        if(shade>0){
          const k=1-shade*shade*(.31+.12*light)
          tex[p]*=k;tex[p+1]*=k;tex[p+2]*=k
        }
        continue
      }
      const roll=d/radius
      const ridge=1-abs(roll+.13)
      const key=chip?.76+.16*sin(phase+t*19+roll*4)+.22*rnd():
        .68+.41*ridge+.19*light*roll+.13*(rnd()-.5)+.07*sin(8*t+phase)
      const colour=gain*key*(1+incline*(t-.5)*.49)
      for(let c=0;c<3;c++)tex[p+c]=byte(tex[p+c]*(1-a)+hue[c]*a*colour)
      tex[p+3]=tex[p+3]*(1-a)+a*fresh
    }
  }
}
for(let layer=0;layer<4;layer++){
  const num=[11600,8200,4900,2780][layer]
  for(let i=0;i<num;i++){
    const x=rnd()*n,z=rnd()*n,chip=rnd()<.049
    const a=sin(x*tau/n*3+.68*cos(z*tau/n*2))+rnd()*(rnd()<.34?2.8:tau)
    const length=chip?14+44*rnd():20+56*rnd()**1.16
    const radius=chip?3+11*rnd()**2:1.25+1.48*rnd()
    const tint=tints[floor(rnd()*tints.length)]
    const gain=(.675+.124*layer)*(.8+.53*rnd())
    const b=(rnd()-.5)*length*(chip?.28:.144)
    line(x,z,a,length,radius,b,tint,gain,layer===3&&!chip?244:27,chip)
  }
}
const header=Buffer.from('P7\nWIDTH '+n+'\nHEIGHT '+n+'\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n')
const target=fileURLToPath(new URL('../../dist/art/vrstva.webp',import.meta.url))
execFileSync('cwebp',['-quiet','-q','94','-alpha_q','96','-m','5','-mt','-o',target,'--','-'],{input:Buffer.concat([header,tex])})
