// Bake just the fixed part of the title shot, retaining real mesh data for
// the moving crowns. Run from the project directory with Playwright and Chrome.
// Pass a frozen dist directory and a destination to regenerate independently.
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {scenes,titleAsset} from '../../dist/title-scenes.js'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
const {chromium}=createRequire(import.meta.url)('playwright')
const root=resolve(process.argv[2]||'dist'),out=resolve(process.argv[3]||'dist/art')
mkdirSync(out,{recursive:true})
const selected=scenes.filter(s=>process.argv.length<5||process.argv.slice(4).includes(s.id))
if(!selected.length)throw Error('Neznámý záběr')
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  for(const shot of selected){
    console.log(shot.name)
    const page=await browser.newPage({viewport:{width:3840,height:2160}})
    page.on('console',m=>{if(m.type()!=='warning')console.log(m.text().slice(0,600))})
    page.on('pageerror',console.error)
    // Instrument only the offline capture. The actual game has no extra
    // render passes, globals or menu-specific code in its forest renderer.
    await page.route('http://forest.test/**',route=>{
      const file=new URL(route.request().url()).pathname
      if(file==='/')return route.fulfill({contentType:'text/html',body:'<style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>'})
      if(file==='/forest.js'||file==='/lens.js'){
        const source=readFileSync(join(root,file),'utf8')
          // In a close-up the subject may be well outside the centre.
          .replace('float plane=linearDepth(vec2(.5));',`float plane=linearDepth(vec2(${(shot.focus??[.5,.5]).join(',')}));`)
          .replace('2350000/(width*hh)','8294400/(width*hh)')
          .replace('const selector=sight', 'window.shot={T,renderer,camera,groves,mats,spores};const selector=sight')
          .replace('quad.add(mesh)','window.depthMap=()=>{mesh.material=create(common+"void main(){float d=linearDepth(v);gl_FragColor=vec4(vec3(min(1.,d/40.)),1.);}");renderer.setRenderTarget(null);renderer.render(quad,camera)};quad.add(mesh)')
        return route.fulfill({contentType:'text/javascript',body:source})
      }
      return route.fulfill({path:join(root,file)})
    })
    await page.goto('http://forest.test/')
    await page.evaluate(async([x,z,height,yaw,pitch,zoom])=>{
      const {makeForest}=await import('/forest.js'),{generate,elevation}=await import('/ecology.js')
      const canvas=document.querySelector('canvas'),world=generate(5347,9)
      const forest=await makeForest(canvas,world),{T,renderer,camera,mats,groves,spores}=window.shot
      let lost=false
      canvas.addEventListener('webglcontextlost',()=>{lost=true})
      function capture(format,quality){
        const url=canvas.toDataURL(format,quality)
        if(lost||renderer.getContext().isContextLost()||!url.startsWith('data:'+format+';base64,'))
          throw Error('Při snímání lesa došlo ke ztrátě obrazu. Zopakuj tento záběr.')
        return url.split(',')[1]
      }
      spores.visible=false
      const player={x,z,y:elevation(x,z)+height,yaw,pitch,zoom,photo:true}
      window.photo=()=>{
        // A tiny change in eye height resets accumulation between captures.
        player.y+=.00002
        for(let i=0;i<8;i++)forest.render(player,2,1)
        if(canvas.width!==3840||canvas.height!==2160)throw Error('Unexpected image size')
        return capture('image/jpeg',.94)
      }
      window.exportCrowns=()=>{
        const v=new T.Vector3(),meshes=[]
        // Instanced conifer sectors stay in the rendered background.
        for(const name of ['crown']){
          const verts=[],indices=[]
          for(const m of groves){
            if(m.material!==mats[name]||!m.visible)continue
            const g=m.geometry,{position,uv,tone}=g.attributes,a=g.index.array
            const gain=tone.normalized?2.5:1
            const keep=[],remap=new Map()
            // Keep the entire connected shoot on one side of the cut.
            const chosen=new Set()
            for(let i=0;i<a.length;i+=3){
              v.fromBufferAttribute(position,a[i])
              if(v.distanceTo(camera.position)>15.5)continue
              v.project(camera)
              if(v.z<1&&Math.abs(v.x)<1.17&&Math.abs(v.y)<1.26)
                for(let j=i;j<i+3;j++)chosen.add(a[j])
            }
            for(const step of [3,-3]){
              for(let i=step>0?0:a.length-3;i>=0&&i<a.length;i+=step)
                if(chosen.has(a[i])||chosen.has(a[i+1])||chosen.has(a[i+2]))
                  for(let j=i;j<i+3;j++)chosen.add(a[j])
            }
            for(let i=0;i<a.length;i+=3){
              if(!chosen.has(a[i])){keep.push(a[i],a[i+1],a[i+2]);continue}
              for(let j=i;j<i+3;j++){
                const id=a[j]
                if(!remap.has(id)){
                  remap.set(id,verts.length/8)
                  verts.push(position.getX(id),position.getY(id),position.getZ(id),uv.getX(id),uv.getY(id),tone.getX(id)*gain,tone.getY(id)*gain,tone.getZ(id)*gain)
                }
                indices.push(remap.get(id))
              }
            }
            g.setIndex(keep)
          }
          if(!verts.length)continue

          meshes.push({name,verts,indices})
          console.log(name,verts.length/8,indices.length/3)
        }
        return {meshes,atlas:mats.crown.uniforms.leaves.value.image.width===3072?4:2,eye:camera.position.toArray(),pitch:player.pitch,yaw:player.yaw,fov:camera.fov}
      }
      window.depth=()=>{window.depthMap();return capture('image/png')}
    },shot.pose)
    const output=name=>join(out,titleAsset(shot.id,name))
    const save=(file,data)=>writeFileSync(output(file),Buffer.from(data,'base64'))
    const poster=await page.evaluate(()=>window.photo())
    const {meshes,...pose}=await page.evaluate(()=>window.exportCrowns())
    const parts=[],layout=[]
    for(const {name,verts,indices} of meshes){
      layout.push({name,vertices:verts.length/8,indices:indices.length})
      const Index=verts.length/8>65535?Uint32Array:Uint16Array
      parts.push(Buffer.from(new Float32Array(verts).buffer),Buffer.from(new Index(indices).buffer))
    }
    const header=Buffer.from(JSON.stringify({...pose,layout}))
    const meta=Buffer.alloc((header.length+7)&~3)
    meta.writeUInt32LE(header.length);header.copy(meta,4)
    const background=await page.evaluate(()=>window.photo())
    const depth=Buffer.from(await page.evaluate(()=>window.depth()),'base64')
    await page.close()
    const tmp=mkdtempSync(join(tmpdir(),'vyprava-depth-'))
    try{
      writeFileSync(join(tmp,'depth.png'),depth)
      execFileSync('cwebp',['-quiet','-lossless',join(tmp,'depth.png'),'-o',join(tmp,'depth.webp')])
      // Do not mix a new poster with a stale backdrop if capture failed.
      save('poster',poster)
      const crowns=Buffer.concat([meta,...parts])
      writeFileSync(output('koruny.bin'),crowns)
      writeFileSync(output('koruny.bin.gz'),gzipSync(crowns,{level:9}))
      save('pruchod.jpg',background)
      writeFileSync(output('hloubka.webp'),readFileSync(join(tmp,'depth.webp')))
    }finally{rmSync(tmp,{recursive:true,force:true})}
  }
} finally {await browser.close()}
