import {DurableObject} from 'cloudflare:workers'

export default {
  fetch(request,env){return env.ASSETS.fetch(request)}
}

// Keep the existing namespace intact without a binding or new writes.
// A previously scheduled alarm may still fire after the deployment.
export class HourlyTotals extends DurableObject{
  alarm(){}
}
