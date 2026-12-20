// A return to the sign can improve the records without earning a second trip.
export function finishTrip(trip,history,weight,largest){
  if(trip.done)return false
  trip.done=true
  history.record=Math.max(history.record,weight)
  history.biggest=Math.max(history.biggest,largest)
  if(trip.continuing)return false
  history.trips++
  const months=history.completedMonths??=[]
  if(!months.includes(trip.month))months.push(trip.month)
  return true
}

export function continueTrip(trip){
  trip.done=false
  trip.continuing=true
}
