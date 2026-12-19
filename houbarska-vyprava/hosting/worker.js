import {DurableObject} from 'cloudflare:workers'
import {serve,enqueue,publish} from './events.js'

export default {fetch:serve}

export class HourlyTotals extends DurableObject{
  add(action){
    return enqueue(this.ctx.storage,action,Date.now())
  }
  alarm(){
    return publish(this.ctx.storage,this.env.POSTHOG_PROJECT_TOKEN,Date.now())
  }
}
