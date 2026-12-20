import test from 'node:test'
import assert from 'node:assert/strict'
import {finishTrip,continueTrip} from '../dist/progress.js'

test('completed months accumulate once per month, even with an older history',()=>{
  const history={trips:3,record:600,biggest:190}
  const trip={month:9}
  assert.equal(finishTrip(trip,history,500,130),true)
  assert.equal(finishTrip(trip,history,500,130),false)
  assert.deepEqual(history,{trips:4,record:600,biggest:190,completedMonths:[9]})
  finishTrip({month:9},history,450,170)
  finishTrip({month:6},history,510,150)
  assert.deepEqual(history.completedMonths,[9,6])
  assert.equal(history.trips,6)
})

test('continuing a saved expedition can improve records without another completion',()=>{
  const history={trips:0,record:0,biggest:0}
  const initial={seed:661,month:7,basket:[0,1,2,3,4,5],answers:{0:'smrk',2:'?'}}
  const trip=structuredClone(initial)
  finishTrip(trip,history,700,140)
  continueTrip(trip)
  const restored=JSON.parse(JSON.stringify(trip))
  assert.deepEqual(restored,{...initial,done:false,continuing:true})
  restored.basket.push(6)
  assert.equal(finishTrip(restored,history,900,200),false)
  continueTrip(restored)
  assert.equal(finishTrip(restored,history,900,200),false)
  assert.deepEqual(history,{trips:1,record:900,biggest:200,completedMonths:[7]})
})
