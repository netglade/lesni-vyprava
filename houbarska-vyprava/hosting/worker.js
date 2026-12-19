import {DurableObject} from 'cloudflare:workers'
import {serve,count,publish} from './counts.js'

export default {fetch:serve}

export class HourlyTotals extends DurableObject{
  count(field){
    return count(this.ctx.storage,field,Date.now())
  }
  alarm(){
    return publish(this.ctx.storage,this.env.POSTHOG_PROJECT_TOKEN,Date.now())
  }
}
