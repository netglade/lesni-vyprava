import test from 'node:test'
import assert from 'node:assert/strict'
import {windAt} from '../dist/wind.js'

test('Poryvy jsou krátké, nepravidelné a mezi nimi je klid',()=>{
  let last=0,active=0
  const starts=[]
  for(let i=0;i<60*220;i++){
    const v=windAt(i/60)
    assert.ok(v>=0&&v<=1&&Math.abs(v-last)<.03)
    if(v>0)active++
    if(!last&&v>0)starts.push(i/60)
    last=v
  }
  assert.ok(active/(60*220)<.27)
  assert.ok(starts.length>=8)
  const gaps=starts.slice(1).map((t,i)=>t-starts[i])
  assert.ok(Math.min(...gaps)>14&&Math.max(...gaps)-Math.min(...gaps)>4)
  assert.equal(windAt(2),0)
  assert.ok(windAt(5.7)>.9)
})
