import * as T from './vendor/three.module.min.js'
import {lighting} from './light.js'

const {sin,cos,PI,min,max}=Math

// Use a low-pass copy of the scanned height for the actual silhouette.
// The normal map supplies the finer fibres between the mesh samples.
export function timberRelief(map){
  const c=document.createElement('canvas'),n=256
  c.width=c.height=n
  const p=c.getContext('2d')
  p.drawImage(map.image,0,0,n,n)
  const data=p.getImageData(0,0,n,n).data
  return (u,v)=>data[4*((Math.floor(u*n)&255)+(Math.floor((1-v)*n)&255)*n)+3]/255
}

// Sweep a rounded rectangular profile down the grain. A shared perimeter
// keeps the cracks continuous over the arrises and all four sides distinct.
export function beam(length,h,d,phase,relief,post=false){
  const r=post?.018:min(h,d)*.15,a=h*.5-r,b=d*.5-r
  const section=[],pos=[],uv=[],faces=[],ends=[],edge=post?.005:.0025
  const sample=post?.009:.019
  for(let side=0;side<4;side++){
    const angle=side*PI/2,c=cos(angle),s=sin(angle)
    const span=side%2?a:b,width=side%2?b:a,n=Math.ceil(2*span/sample)
    for(let i=0;i<n;i++){
      const v=span*(2*i/n-1)
      section.push([(width+r)*c-v*s,(width+r)*s+v*c,c,s])
    }
    const steps=post?7:4
    for(let i=0;i<steps;i++){
      const t=angle+PI*.5*i/steps
      section.push([width*c-span*s+r*cos(t),width*s+span*c+r*sin(t),cos(t),sin(t)])
    }
  }
  const count=section.length,stride=count+1,dist=[0]
  for(let j=1;j<=count;j++){
    const [y,z]=section[j%count],[Y,Z]=section[j-1]
    dist.push(dist[j-1]+Math.hypot(y-Y,z-Z))
  }
  const n=Math.ceil(length/(post?.017:.05))
  for(let i=-1;i<=n+1;i++){
    const t=max(0,min(i/n,1)),bevel=i<0||i>n?edge:0
    const x=(t-.5)*(length-2*edge+2*bevel)
    for(let j=0;j<=count;j++){
      const [y,z,ny,nz]=section[j%count],arc=dist[j]/dist[count]
      const u=arc+phase,v=phase*.7+x/(post?1.27:.66)
      const grain=relief(u,v)-.79
      const wash=sin(arc*6*PI+phase*24+x*3.1)+.52*cos(arc*14*PI-5*x)
      // Keep the bevel inside the rounding even across a deep knot.
      const reliefDepth=(post?.011:.004)*grain+(post?.00245:.00066)*wash
      const offset=max(-.43*(r-edge),reliefDepth)-bevel
      const bend=post?.0035*sin(t*5+phase*6):.0013*sin(t*PI)
      // Slightly uneven saw cuts at the eaves, independent of the bevel.
      const cut=sin(arc*PI*8+phase*16)*min(.0011,.085*(r-edge))*(2*t-1)
      pos.push(x+cut,y+ny*offset+bend,z+nz*offset)
      uv.push(u,v);ends.push(0)
      if(i>=0&&j){
        const k=pos.length/3-1
        faces.push(k-stride-1,k-stride,k,k-stride-1,k,k-1)
      }
    }
  }
  // Separate cut faces keep their end grain and normals out of the side UVs.
  for(const side of [-1,1]){
    const first=side<0?0:(n+2)*stride,centre=pos.length/3
    pos.push(side*length*.5,0,0);uv.push(0,0);ends.push(1)
    for(let j=0;j<count;j++){
      const i=3*(first+j),next=centre+1+(j+1)%count,k=centre+j+1
      pos.push(pos[i],pos[i+1],pos[i+2]);uv.push(pos[i+1],pos[i+2]);ends.push(1)
      if(side>0)faces.push(centre,k,next)
      else faces.push(centre,next,k)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('endGrain',new T.Float32BufferAttribute(ends,1))
  g.setIndex(faces);g.computeVertexNormals()
  const normals=g.attributes.normal,v=new T.Vector3(),w=new T.Vector3()
  for(let i=0;i<n+3;i++){
    const k=stride*i
    v.fromBufferAttribute(normals,k).add(w.fromBufferAttribute(normals,k+count)).normalize()
    normals.setXYZ(k,v.x,v.y,v.z);normals.setXYZ(k+count,v.x,v.y,v.z)
  }
  return g
}

export function timberMaterial(maps,uniforms,paint){
  const mat=new T.ShaderMaterial({
    uniforms:{...uniforms,boards:{value:maps.tramy},relief:{value:maps['tramy-n']},paint:{value:paint}},
    vertexShader:`
      attribute vec4 finish;
      attribute float endGrain;
      varying vec3 wp,N;
      varying vec2 tex;
      varying vec4 surface;
      varying float cut;
      void main(){
        wp=position;N=normal;tex=uv;surface=finish;cut=endGrain;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:lighting+`
      uniform sampler2D boards,relief,paint,moss;
      varying vec3 wp,N;
      varying vec2 tex;
      varying vec4 surface;
      varying float cut;
      void main(){
        vec3 n=normalize(N),eye=normalize(cameraPosition-wp);
        vec3 dx=dFdx(wp),dy=dFdy(wp);
        vec2 tx=dFdx(tex),ty=dFdy(tex);
        vec2 px=dFdx(surface.yz),py=dFdy(surface.yz);
        vec3 u=normalize(dx*ty.y-dy*tx.y);
        vec3 v=normalize(dy*tx.x-dx*ty.x);
        vec3 base;
        if(cut>.5){
          vec2 p=tex+vec2(.022,.016);
          float r=length(p)+.0018*(noise2(p*85.)-.5);
          float rings=sin(r*1420.+1.8*sin(r*155.));
          float fade=1.-smoothstep(.0006,.0028,fwidth(r));
          base=vec3(.373,.293,.215)*(.96+.15*fade*rings+.31*(noise2(p*720.)-.5));
        }else{
          float depth=textureGrad(relief,tex,tx,ty).a-.79;
          vec2 q=tex+vec2(dot(eye,u),dot(eye,v))*depth*.005/max(.4,dot(n,eye));
          vec3 grain=textureGrad(relief,q,tx,ty).rgb*2.-1.;
          base=textureGrad(boards,q,tx,ty).rgb*vec3(1.18,1.065,.932);
          // The damp foot picks up moss in hollows, tapering into dry wood.
          if(surface.w>-.5 && surface.z< -6.){
            vec3 mossy=textureGrad(moss,q*2.7,tx*2.7,ty*2.7).rgb;
            float damp=smoothstep(6.1,10.4,-surface.z);
            float cover=smoothstep(.45,.82,mossy.g*.78+.52*damp-.34*depth);
            base=mix(base,mossy*vec3(.98,1.14,.91),damp*cover);
          }
          // Paint hugs the hewn post, including local dents and splits.
          if(surface.w>0. && abs(surface.y)<.5 && abs(surface.z)<.5){
            vec4 ink=textureGrad(paint,surface.yz+.5,px,py);
            ink.a*=1.-smoothstep(.475,.499,max(abs(surface.y),abs(surface.z)));
            base=mix(base,ink.rgb*(.83+.54*base.g),ink.a*.89*smoothstep(-.42,-.10,depth));
          }
          n=normalize(n+1.23*(u*grain.x+v*grain.y));
        }
        float key=sunAt(wp,normalize(N));
        vec3 col=lambert(base,n,key,surface.x,.025);
        col+=vec3(.045,.037,.026)*pow(max(0.,dot(n,normalize(sunVector+eye))),14.)*key;
        gl_FragColor=vec4(pow(max(vec3(.0),exposed(col,wp)),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`
  })
  mat.userData.sunCaster='SOLID'
  mat.addEventListener('dispose',()=>paint.dispose())
  return mat
}
