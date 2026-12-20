// Run with Node and cwebp after regenerating the full-resolution maps.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {mobileWidths,texturePath} from '../dist/mobile.js'

const root=fileURLToPath(new URL('../dist/',import.meta.url))
for(const [file,width] of mobileWidths){
  const encoding=file.endsWith('hloubka.webp')?['-lossless']:['-q','86']
  execFileSync('cwebp',['-quiet','-mt',...encoding,'-resize',String(width),'0',
    root+texturePath(file,false),'-o',root+texturePath(file,true)])
}
