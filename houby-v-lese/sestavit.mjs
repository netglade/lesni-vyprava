import {readFileSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const here=dirname(fileURLToPath(import.meta.url)),dist=join(here,'../houbarska-vyprava/dist')
const from=resolve(process.argv[2]||'zabery')
const font=readFileSync(join(dist,'game.css'),'utf8').split('\n').filter(l=>l.startsWith('@font-face')).join('\n').replace(/url\((vendor\/[^)]+)\)/g,(_,p)=>'url(data:font/woff2;base64,'+readFileSync(join(dist,p),'base64')+')')
const credits=['fraunces','nunito-sans'].map(s=>readFileSync(join(dist,'vendor/LICENSE-'+s+'.txt'),'utf8')).join('\n')
const frames=[0,1,2].map(i=>['full'+(2*i+1),'full'+(2*i),'far'+(3*i)].map(n=>[0,1,2,3].map(k=>'data:image/jpeg;base64,'+readFileSync(join(from,n+'-'+k+'.jpg'),'base64'))))
const body=readFileSync(join(here,'prehled.html'),'utf8').replace('/*FONTS*/',()=>font).replace('/*FRAMES*/',()=>JSON.stringify(frames))
writeFileSync(join(here,'../Lesni-vyprava-houby-v-lese.html'),body+'\n<!--'+credits.replaceAll('-->','-- >')+'-->')
