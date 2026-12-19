const {chromium}=require('playwright')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
const poses=require('./poses.json'),crouch=[[120,1.3,1.07],[316,.88,.61],[137,1.55,.59]]
const root=path.resolve(process.argv[2]||path.join(__dirname,'../houbarska-vyprava/dist'))
const out=path.resolve(process.argv[3]||path.join(__dirname,'zabery')),alt=path.join(out,'variants')
const settings=[[0,0,0],[1,0,.53],[0,1,.87],[1,.81,1]]
execFileSync(process.execPath,[path.join(__dirname,'pripravit.mjs'),root,alt])
async function capture(browser,current){
  const p=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await p.route('http://les.test/**',r=>{
    const f=new URL(r.request().url()).pathname
    if(f==='/')return r.fulfill({contentType:'text/html',body:'<body style="margin:0"><canvas style="width:100%;height:100%"></canvas></body>'})
    return r.fulfill({path:path.join(!current&&fs.existsSync(path.join(alt,f))?alt:root,f)})
  })
  await p.goto('http://les.test/')
  await p.evaluate(async()=>{
    const {generate,terrainSurface,elevation}=await import('./ecology.js'),{makeForest}=await import('./forest.js')
    const canvas=document.querySelector('canvas'),world=generate(661,9),view=await makeForest(canvas,world),ground=terrainSurface()
    window.shot=([id,az,el,reach,zoom,shift=0,raise=0],mode)=>{
      const f=world.finds[id],size=f.scale*(f.id==='bedla'?.285:f.id==='klouzek'?.097:.089)
      const photo=!!zoom,d=photo?reach*Math.cos(el):el
      const x=f.x+Math.cos(az)*d,z=f.z+Math.sin(az)*d
      const y=photo?ground(f.x,f.z)+size*.48+reach*Math.sin(el):elevation(x,z)+.55
      const pitch=photo?-el+raise:Math.atan2(ground(f.x,f.z)+(f.id==='bedla'?.14:.05)-y,d)
      const player={x,z,y,pitch,yaw:az-Math.PI/2+shift,photo,zoom,knife:!photo}
      view.setFinish?.(...mode)
      for(let i=0;i<(photo?8:1);i++)view.render(player,2,1)
      return canvas.toDataURL('image/jpeg',.965).split(',')[1]
    }
  })
  for(const k of current?[0]:[1,2,3]){
    for(const [i,pose] of [...poses,...crouch].entries()){
      const data=await p.evaluate(([pose,mode])=>shot(pose,mode),[pose,settings[k]])
      if(errors.length)throw Error(errors.join('\n'))
      fs.writeFileSync(path.join(out,(i<6?'full'+i:'far'+3*(i-6))+'-'+k+'.jpg'),Buffer.from(data,'base64'))
    }
  }
  await p.close()
}
;(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{await capture(browser,true);await capture(browser,false)}finally{await browser.close()}
})()
