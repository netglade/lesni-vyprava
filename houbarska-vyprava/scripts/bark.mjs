// Build the runtime PBR maps from the unpacked CC0 scans listed in VYTVARNE-PODKLADY.md.
// node scripts/bark.mjs <scan directory>   (ffmpeg and cwebp are required)
import {execFileSync as run} from 'node:child_process'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const src=process.argv[2],dst=fileURLToPath(new URL('../dist/art/',import.meta.url))
if(!src)throw new Error('Zadej adresář s rozbalenými podklady pro kůru.')
const sets=[
  ['finebark','Bark005',1536,768],
  ['ridged','Bark012',1536,1536],
  ['flakes','Bark014',1280,1280],
  ['firskin','fir_tree_01',1280,1280]
]
for(const [name,id,w,h] of sets){
  const files=id.startsWith('Bark')?['Color','NormalGL','Displacement'].map(k=>id+'_2K-JPG_'+k+'.jpg'):
      ['diff','nor_gl','disp'].map(k=>id+'-bark_'+k+'.jpg')
  const [col,nrm,height]=files.map(f=>join(src,f))
  const output=suffix=>join(dst,name+suffix+'.webp')
  const opts=['-quiet','-q','89','-m','5','-mt']
  run('cwebp',[...opts,'-resize',String(w),String(h),col,'-o',output('')])
  const pixels=(f,fmt)=>run('ffmpeg',['-v','error','-i',f,'-vf','scale='+w+':'+h+':flags=lanczos','-pix_fmt',fmt,'-f','rawvideo','-'],{maxBuffer:48e6})
  const normal=pixels(nrm,'rgba'),depth=pixels(height,'gray')
  if(normal.length!==w*h*4||depth.length!==w*h)throw new Error(id)
  // Store height beside the OpenGL tangent-space normal. Reserve the low
  // end of the range so the browser can unpremultiply without losing detail.
  let lo=255,hi=0,avg=0
  for(let i=0;i<depth.length;i++){
    const d=depth[i];lo=Math.min(lo,d);hi=Math.max(hi,d);avg+=d
    normal[i*4+3]=64+Math.round(.74*d)
  }
  const header=Buffer.from('P7\nWIDTH '+w+'\nHEIGHT '+h+'\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n')
  run('cwebp',[...opts,'-alpha_q','69','-o',output('-n'),'--','-'],{input:Buffer.concat([header,normal])})
  const rgb=pixels(col,'rgb24'),sum=[0,0,0]
  for(let i=0;i<rgb.length;i++)sum[i%3]+=rgb[i]
  console.log(name,sum.map(x=>Math.round(x/w/h)),lo,avg/depth.length,hi)
}
