import {random} from './ecology.js'

const {sin,cos,atan2,abs,max,PI}=Math
const step=1/120,reach=.028

// Positions in metres along and across the scent trail. On the mound each
// worker has its own bearing from the entrance instead of a common trail.
export function colonyWorkers(site){
  const rand=random(Math.floor(site.phase*1e8)),range=(a,b)=>a+(b-a)*rand()
  const trailCount=site.trailCount??Math.ceil(site.length*39)
  const workers=[]
  function chooseLeg(a,dir){
    a.dir=dir
    a.carry=dir<0&&rand()<.33
    if(dir>0){
      a.end=a.onTrail?site.length-range(-.012,.055):range(.18,.37)
      a.bearing=rand()*2*PI
    }
    a.next=0
    a.probe=0
  }
  for(let i=0;i<trailCount+36;i++){
    const a={onTrail:i<trailCount,size:range(.99,1.22),wiggle:range(0,2*PI),
      pace:range(.039,.079),side:range(-.022,.022),pause:0,speed:0,stride:rand()*2*PI}
    const start=a.onTrail?2*(i+rand())/trailCount:rand()*2
    chooseLeg(a,1)
    if(start>1)chooseLeg(a,-1)
    a.along=(1-abs(start-1))*a.end
    a.heading=(a.dir<0?PI:0)+range(-.52,.52)
    workers.push(a)
  }

  // Only test immediate neighbours, including an approaching worker on
  // the other side. Leave room to pass a stationary ant with a needle.
  const first=new Int16Array(Math.ceil(site.length/reach)+4)
  const next=new Int16Array(trailCount)
  function tick(){
    first.fill(-1)
    for(let i=0;i<trailCount;i++){
      const bin=Math.floor(workers[i].along/reach)
      next[i]=first[bin];first[bin]=i
    }
    for(const a of workers){
      if(a.along>=a.end&&a.dir>0){
        chooseLeg(a,-1)
        a.pause=range(.04,.44)
      }else if(a.along<=0&&a.dir<0){
        chooseLeg(a,1)
        a.along=0;a.side=0;a.heading=0
      }
      if(a.pause>0){
        a.pause-=step
        a.speed=0
        continue
      }
      a.next-=step
      if(a.next<=0){
        a.next=range(.14,.6)
        a.target=range(-.03,.03)*(rand()<.15?2:1)
        a.cruise=a.pace*range(.61,1.32)*(a.carry?.81:1)
        // Briefly inspect the ground or double back in a loop. A loaded
        // worker keeps going home even when it leaves the centre line.
        const exploring=!a.carry&&a.along>.055&&a.along<a.end-.055&&rand()<.05
        a.probe=exploring?(rand()<.5?-1:1)*range(2.14,2.85):0
        if(a.probe)a.next=range(.42,.71)
        else if(rand()<.18)a.pause=range(.08,.58)
      }
      let speed=a.cruise,steer=atan2((a.target-a.side)*a.dir,.022)
      if(a.probe&&abs(a.side)<.046)steer=a.probe
      if(a.onTrail){
        const bin=Math.floor(a.along/reach)
        let closest=reach
        for(let k=max(0,bin-1);k<=bin+1;k++)for(let j=first[k];j>=0;j=next[j]){
          const b=workers[j],ahead=(b.along-a.along)*a.dir
          if(ahead<=0||ahead>=closest)continue
          const across=(b.side-a.side)*a.dir
          if(abs(across)>.012)continue
          closest=ahead
          const away=across>0?-1:1
          steer=away*(1.46-.64*ahead/reach)
          speed=a.cruise*(.42+.58*ahead/reach)
        }
      }
      if(abs(a.side)>.056)steer=-Math.sign(a.side)*a.dir*1.25
      const diff=steer+(a.dir<0?PI:0)-a.heading
      a.heading+=atan2(sin(diff),cos(diff))*.148
      a.speed+=(speed-a.speed)*.135
      const ds=a.speed*step
      a.along=max(0,a.along+ds*cos(a.heading))
      a.side+=ds*sin(a.heading)
      a.stride+=ds*580/a.size
    }
  }
  // Fixed steps give the same encounters at different frame rates.
  let remainder=0
  function advance(dt){
    remainder+=dt/step
    while(remainder>=1){tick();remainder--}
  }
  advance(.65)
  return {workers,advance}
}
