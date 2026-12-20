import http from 'node:http'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {versionScript} from './scripts/version.mjs'
const root=path.resolve('dist')
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.hdr':'image/vnd.radiance','.woff2':'font/woff2','.svg':'image/svg+xml','.txt':'text/plain','.mp3':'audio/mpeg'}
const port=Number(process.env.PORT)||3148
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost')
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname))
    if(!file.startsWith(root+path.sep))throw Error()
    const bytes=file===path.join(root,'version.js')?versionScript():await readFile(file)
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'})
    res.end(bytes)
  }catch{res.writeHead(404);res.end('Nenalezeno')}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
