// No client SDK, identity, background timer or retries. Only the hosted game
// has a receiver. Network errors must not affect the action that triggered it.
export const gameOrigin='https://lesni-vyprava.netglade.dev'
export function testMode(client=globalThis){
  if(!client.document||client.navigator?.webdriver||client.process?.versions?.node)return true
  const query=new URLSearchParams(client.location.search)
  return ['test','statistika','zpomalenySber'].some(key=>query.has(key))
}
export async function record(event,properties={},client=globalThis){
  if(client.location?.origin!==gameOrigin||testMode(client))return
  try{
    await client.fetch('/events',{
      method:'POST',mode:'same-origin',credentials:'omit',referrerPolicy:'origin',
      keepalive:true,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event,properties})
    })
  }catch{}
}

// Sum the increments, never the running totals. Round the endpoints first so
// the increments still add up after saving and continuing an expedition.
export function checkpoint(trip){
  const elapsed_s=Math.round(trip.elapsed)
  const added_s=elapsed_s-(trip.lastPickSecond??0)
  trip.lastPickSecond=elapsed_s
  return {elapsed_s,added_s:Math.max(0,added_s)}
}
