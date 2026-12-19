// Pack the Poly Haven rough_wood 2K JPG set. Run with the directory
// containing rough_wood_{diff,ao,nor_gl,disp}_2k.jpg as the argument.
import {execFileSync as run} from 'node:child_process'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const size=1536,dir=process.argv[2]
const out=fileURLToPath(new URL('../dist/art/',import.meta.url))
function read(id,format){
  return run('ffmpeg',['-v','error','-i',join(dir,'rough_wood_'+id+'_2k.jpg'),
    '-vf','scale='+size+':'+size+':flags=lanczos','-pix_fmt',format,'-f','rawvideo','-'],{maxBuffer:12e6})
}
const color=read('diff','rgb24'),ao=read('ao','gray'),normal=read('nor_gl','rgba'),height=read('disp','gray')
for(let i=0;i<height.length;i++){
  for(let j=0;j<3;j++)color[3*i+j]*=.53+.47*ao[i]/255
  normal[4*i+3]=72+Math.round(.71*height[i])
}
function pack(key,channels,data){
  const header=Buffer.from('P7\nWIDTH '+size+'\nHEIGHT '+size+'\nDEPTH '+channels+'\nMAXVAL 255\nTUPLTYPE '+(channels===4?'RGB_ALPHA':'RGB')+'\nENDHDR\n')
  run('cwebp',['-quiet','-q','88','-m','5','-alpha_q','72','-mt','-o',join(out,key+'.webp'),'--','-'],{input:Buffer.concat([header,data])})
}
pack('tramy',3,color)
pack('tramy-n',4,normal)
