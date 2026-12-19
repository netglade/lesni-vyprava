import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,trail,cross,loopRadius,radius,distance,pathDist} from '../dist/ecology.js'
import {clearLine} from '../dist/walk.js'
import {beam} from '../dist/timber.js'
import {Vector3} from '../dist/vendor/three.module.min.js'
import {waymarks} from '../dist/waymarks.js'

test('Na hlavní pěšině je za každým ze tří křížení značka pro oba směry',()=>{
  for(let i=0;i<36;i++){
    const world=generate(661+15479*i,6+i%6),marks=waymarks(world)
    assert.equal(marks.length,6)
    assert.equal(new Set(marks.map(m=>m.host)).size,6)
    const crossings=new Set(marks.map(m=>m.from))
    assert.equal(crossings.size,3)
    for(const from of crossings){
      const {x,z}=from
      assert.equal(x,trail(z))
      assert(Math.abs(Math.abs(z)<10?z-cross(x):Math.hypot(x,z)-loopRadius(Math.atan2(z,x)))<.001)
      for(const dir of [-1,1]){
        const {host}=marks.find(m=>m.from===from&&(m.host.z-z)*dir>0)
        assert(Math.abs(host.z-z)>=2&&Math.abs(host.z-z)<=8)
        assert(Math.hypot(host.x,host.z)<radius)
        assert(Math.abs(host.x-trail(host.z))<=2.75)
        assert(clearLine(from,host,world.trees,.22))
        assert(pathDist(host.x,host.z)>.8)
        if(host.index===undefined){
          assert(world.rocks.every(r=>distance(r,host)>r.r+.16))
          assert(world.finds.every(f=>distance(f,host)>.35))
        }else assert.equal(host,world.trees[host.index])
      }
    }
  }
})

test('Na holém okraji pěšiny nesou značky sloupky a zůstanou mimo cestu',()=>{
  const marks=waymarks({trees:[],rocks:[],finds:[]})
  assert.equal(marks.length,6)
  assert(marks.every(({host})=>pathDist(host.x,host.z)>.8))
})

test('Tesané dřevo má prostorový reliéf, spojitý obvod a samostatná čela',()=>{
  const smooth=()=>.79
  const grain=(u,v)=>.73+.16*Math.sin(6*Math.PI*u)*Math.cos(2*Math.PI*v)
  for(const [length,h,d,post] of [[2.445,.164,.164,true],[.52,.029,.074,false]]){
    const base=beam(length,h,d,.012,smooth,post)
    const board=beam(length,h,d,.012,grain,post)
    const {position,normal,uv,endGrain}=board.attributes
    assert.notDeepEqual(position.array,base.attributes.position.array)
    assert.equal(position.count,uv.count)
    const point=new Vector3(),other=new Vector3()
    const sides=endGrain.array.indexOf(1)
    assert(sides>0&&sides<position.count)
    let stride=1
    while(uv.getY(stride)===uv.getY(0))stride++
    for(let i=0;i<sides;i+=stride){
      for(const attr of [position,normal]){
        point.fromBufferAttribute(attr,i)
        other.fromBufferAttribute(attr,i+stride-1)
        assert(point.distanceTo(other)<.00001)
      }
    }
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(normal,i)
      assert(Math.abs(point.length()-1)<.0001)
      if(i>=sides)assert(Math.abs(point.x)>.95)
    }
    assert(board.index.array.every(i=>i<position.count))
  }
})
