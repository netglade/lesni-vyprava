import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Raycaster,Vector3} from '../dist/vendor/three.module.min.js'
import {generate,elevation,start,random,radius} from '../dist/ecology.js'
import {wildlife} from '../dist/wildlife.js'

const player=({x,z}=start)=>({x,z,yaw:-.065,y:elevation(x,z)+1.32})
function checkSquirrelRange(p,{x,z}){
  const d=Math.hypot(x-p.x,z-p.z)
  assert.ok(d>=7&&d<=9,`Veverka je ${d} m od hráče`)
}
test('Zvěř vzniká až při průchodu, klid, focení a sběr nespouštějí nové setkání',()=>{
  const scene=new Scene(),p=player(),fauna=wildlife(scene,generate(5563,9),{})
  const creatures=scene.children[0]
  for(let i=0;i<120000;i++){
    const paused=i>80000
    p.photo=i>40000&&!paused
    if(p.photo||paused)p.x=(i%2)*.03
    fauna.move(p,.2*i,paused)
  }
  assert.equal(creatures.children.length,0)
  assert.equal(fauna.preview('other',p,0),0)
  fauna.dispose()
  assert.equal(scene.children.length,0)
})

test('Srnka, zajíc, veverka a pták překonají volný průsek, při focení zůstanou v klidu a nepřijímají zásahy',()=>{
  const scene=new Scene(),w=generate(490123,9),p=player(),fauna=wildlife(scene,w,{})
  for(const kind of ['deer','bird','hare','squirrel']){
    let time=0
    const duration=fauna.preview(kind,p,time)
    assert.ok(duration>1&&duration<5)
    const animal=scene.children[0].children.find(node=>node.visible)
    if(kind!=='bird')assert.equal(animal.name,kind)
    const start=animal.position.clone()
    if(kind==='squirrel')checkSquirrelRange(p,start)
    const frame=duration/121
    for(let i=1;i<=120;i++){
      fauna.move(p,time+=frame)
      animal.updateMatrixWorld(true)
      const {x,z}=animal.position
      if(kind==='squirrel')checkSquirrelRange(p,animal.position)
      for(const tree of w.trees)assert.ok((tree.x-x)**2+(tree.z-z)**2>tree.r**2)
      if(i===60){
        const position=animal.position.clone()
        const ray=new Raycaster(new Vector3(x,animal.position.y+2,z),new Vector3(0,-1,0))
        assert.deepEqual(ray.intersectObject(animal,true),[])
        for(let j=0;j<20;j++)fauna.move({...p,photo:true},time+=frame)
        for(let j=0;j<20;j++)fauna.move(p,time+=frame,true)
        assert.deepEqual(animal.position,position)
        animal.traverse(m=>{
          assert.ok(m.matrixWorld.elements.every(Number.isFinite))
          if(m.geometry){
            const g=m.geometry
            assert.ok(g.index.array.every(v=>v<g.attributes.position.count))
            for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
          }
        })
      }
    }
    assert.ok(animal.position.distanceTo(start)>(kind==='squirrel'?5.9:kind==='hare'?8.8:11))
    const visibility=animal.getObjectByProperty('isMesh',true).material.uniforms.visibility
    assert.equal(visibility.value,1)
    const end=animal.position.clone()
    // Keep watching after the initial crossing, even when a trunk intervenes.
    for(let i=0;i<1200&&animal.visible;i++){
      const before=animal.position.clone()
      p.yaw=Math.atan2(before.x-p.x,p.z-before.z)
      fauna.move(p,time+=.05)
      const {x,z,y}=animal.position
      assert.ok(Math.hypot(x-before.x,z-before.z)<.52)
      if(Math.hypot(x,z)<=radius){
        assert.ok(animal.visible)
        assert.equal(visibility.value,1)
      }
      if(kind==='bird')assert.ok(y>elevation(x,z)+1)
      else assert.equal(y,elevation(x,z))
      for(const tree of w.trees)assert.ok((tree.x-x)**2+(tree.z-z)**2>tree.r**2)
    }
    assert.equal(animal.visible,false)
    assert.ok(Math.hypot(animal.position.x,animal.position.z)>radius+8)
    assert.ok(animal.position.distanceTo(end)>10)
    p.yaw=-.065
  }
  fauna.dispose()
  assert.equal(scene.children.length,0)
})

test('Při chůzi vpřed je veverka uprostřed přeběhu dobře vidět',()=>{
  const scene=new Scene(),p=player(),fauna=wildlife(scene,generate(5563,9),{})
  const dt=fauna.preview('squirrel',p,0)/60
  assert.ok(dt>0)
  for(let i=1;i<=30;i++){
    p.x+=Math.sin(p.yaw)*2.56*dt
    p.z-=Math.cos(p.yaw)*2.56*dt
    fauna.move(p,i*dt)
  }
  const animal=scene.getObjectByName('squirrel')
  assert.ok(animal.visible)
  animal.traverse(m=>{
    if(m.material)assert.ok(m.material.uniforms.visibility.value>.95)
  })
  fauna.dispose()
})

test('Veverka vyšplhá na kmen, otočí se, sleze hlavou dolů a pokračuje za hranici lesa',()=>{
  const scene=new Scene(),p=player(),world=generate(5563,9),fauna=wildlife(scene,world,{})
  const duration=fauna.preview('squirrel',p,0,true)
  const animal=scene.getObjectByName('squirrel')
  let time=0,up=false,down=false,top=0,host
  for(let i=1;i<=480;i++){
    const before=animal.position.clone()
    fauna.move(p,time+=duration/480)
    checkSquirrelRange(p,animal.position)
    const {x,y,z}=animal.position
    const h=y-elevation(x,z)
    assert.ok(animal.position.distanceTo(before)<.12)
    if(h<1)continue
    const facing=new Vector3(1,0,0).applyQuaternion(animal.quaternion)
    if(!host)host=world.trees.find(t=>Math.hypot(x-t.x,z-t.z)<t.r+.26)
    assert.ok(host&&Math.hypot(x-host.x,z-host.z)<host.r+.45)
    if(h<1.9&&y>before.y&&facing.y>.9)up=true
    if(h<1.9&&y<before.y&&facing.y<-.9)down=true
    if(!top){
      const position=animal.position.clone(),orientation=animal.quaternion.clone()
      for(let j=0;j<20;j++)fauna.move({...p,photo:true},time+=.1)
      assert.deepEqual(animal.position,position)
      assert.ok(animal.quaternion.equals(orientation))
    }
    top=Math.max(top,h)
  }
  assert.ok(up&&down&&top>2)
  checkSquirrelRange(p,host)
  assert.equal(animal.position.y,elevation(animal.position.x,animal.position.z))
  for(let i=0;i<600&&animal.visible;i++)fauna.move(p,time+=.1)
  assert.equal(animal.visible,false)
  assert.ok(Math.hypot(animal.position.x,animal.position.z)>radius)
  fauna.dispose()
})

test('Veverka sleze z prvního stromu, přeběhne k druhému a vyšplhá na něj',()=>{
  const scene=new Scene(),p=player({x:1.9,z:26.15}),world=generate(5563,9),fauna=wildlife(scene,world,{})
  const duration=fauna.preview('squirrel',p,0,'pair')
  const animal=scene.getObjectByName('squirrel')
  const height=()=>animal.position.y-elevation(animal.position.x,animal.position.z)
  const host=()=>world.trees.find(t=>Math.hypot(t.x-animal.position.x,t.z-animal.position.z)<t.r+.35)
  const first=host()
  assert.ok(first&&height()>2)
  checkSquirrelRange(p,first)
  checkSquirrelRange(p,animal.position)
  let time=0,landed=false,second,ran=0
  for(let i=1;i<=600;i++){
    const before=animal.position.clone(),dt=duration/600
    fauna.move(p,time+=dt)
    checkSquirrelRange(p,animal.position)
    const {x,y,z}=animal.position
    assert.ok(animal.position.distanceTo(before)<.12)
    if(height()===0&&!second){
      if(landed){
        const speed=Math.hypot(x-before.x,z-before.z)/dt
        assert.ok(speed>=3.2*1.15&&speed<=4.2*1.15)
        ran+=speed*dt
      }
      landed=true
    }
    if(height()>1.1&&!second){
      const facing=new Vector3(1,0,0).applyQuaternion(animal.quaternion)
      if(!landed&&y<before.y)assert.ok(facing.y<-.9)
      if(landed&&height()>2&&y>before.y){
        second=host()
        assert.ok(second&&second!==first&&facing.y>.9)
      }
    }
  }
  assert.ok(ran>1.5&&second)
  checkSquirrelRange(p,second)
  assert.equal(height(),0)
  for(let i=0;i<600&&animal.visible;i++)fauna.move(p,time+=.1)
  assert.equal(animal.visible,false)
  assert.ok(Math.hypot(animal.position.x,animal.position.z)>radius)
  fauna.dispose()
})

test('Na volném prostranství bez stromů veverka přeběhne po zemi',()=>{
  const scene=new Scene(),p=player(),fauna=wildlife(scene,{seed:12,month:9,trees:[],rocks:[]},{})
  const duration=fauna.preview('squirrel',p,0,'pair')
  assert.ok(duration>1&&duration<4)
  for(let i=1;i<90;i++){
    fauna.move(p,duration*i/90)
    const {x,y,z}=scene.getObjectByName('squirrel').position
    assert.equal(y,elevation(x,z))
  }
  fauna.dispose()
})

test('První setkání přijdou brzy, další mají delší rozestupy měřené chůzí',()=>{
  const scene=new Scene(),p=player(),w=generate(490123,9)
  const fauna=wildlife(scene,w,{},[],random(55))
  const sightings={bird:[],squirrel:[],hare:[],deer:[]}
  let prev=new Set()
  for(let i=0;i<=7200;i++){
    p.x=start.x+.02*(i%2)
    fauna.move(p,i*.125)
    const active=new Set(scene.children[0].children.filter(m=>m.visible))
    const arrivals=[...active].filter(m=>!prev.has(m))
    assert.ok(arrivals.length<=1)
    for(const {name} of arrivals){
      sightings[name==='jay'||name==='blackbird'?'bird':name].push(i*.125)
    }
    prev=active
  }
  for(const [kind,firstMin,firstMax,min,max] of [
    ['bird',15,30,45,90],['squirrel',35,50,105,150],['hare',60,90,180,360],['deer',110,130,300,600]
  ]){
    const times=sightings[kind]
    assert.ok(times.length>=2,kind)
    assert.ok(times[0]>=firstMin&&times[0]<=firstMax+.125,kind+' '+times)
    for(let i=1;i<times.length;i++){
      const gap=times[i]-times[i-1]
      assert.ok(gap>=min&&gap<=max+4,kind+' '+gap)
    }
  }
  fauna.dispose()
})

test('Při pohledu do země se setkání odloží a po zvednutí hlavy se zkusí znovu',()=>{
  const scene=new Scene(),p=player(),fauna=wildlife(scene,generate(490123,9),{},[],random(123))
  for(let i=0;i<=1400;i++){
    p.x=start.x+.015*(i%2);p.pitch=i<1350?-1.42:0
    fauna.move(p,i*.1)
    if(i<1350)assert.equal(scene.children[0].children.length,0)
  }
  assert.ok(scene.children[0].children.length>0)
  fauna.dispose()
})
