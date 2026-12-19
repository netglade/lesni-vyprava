import {DurableObject} from 'cloudflare:workers'
import {serve} from './events.js'

export default {
  fetch(request,env){return serve(request,env)}
}

// Keep the existing namespace intact without a binding or new writes.
// A previously scheduled alarm may still fire after the deployment.
export class HourlyTotals extends DurableObject{
  alarm(){}
}
