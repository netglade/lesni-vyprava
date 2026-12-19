import test from 'node:test'
import assert from 'node:assert/strict'
import {Triangle,Vector3} from '../dist/vendor/three.module.min.js'
import {canopy} from '../dist/canopy.js'
import {elevation,random} from '../dist/ecology.js'

class Surface {
  add(kind,p,a,len,rise){this.point(p.x+len*Math.cos(a),p.y+rise,p.z+len*Math.sin(a))}
  pos=[]
  faces=[]
  point(x,y,z){this.pos.push(x,y,z)}
  quad(a,b,c,d){this.faces.push(a,b,d,b,c,d)}
}

// Compare against the actual triangle surface, including bends between
// the original knots. The stem itself is not part of this test mesh.
function nearWood(mesh,p){
  const tri=new Triangle(),q=new Vector3()
  for(let i=0;i<mesh.faces.length;i+=3){
    const a=mesh.points[mesh.faces[i]],b=mesh.points[mesh.faces[i+1]],c=mesh.points[mesh.faces[i+2]]
    if(p.y<Math.min(a.y,b.y,c.y)-.07||p.y>Math.max(a.y,b.y,c.y)+.07)continue
    tri.set(a,b,c).closestPointToPoint(p,q)
    if(q.distanceToSquared(p)<.07**2)return true
  }
  return false
}

test('Výhony navazují na zakřivená ramena a za vrcholem kmene pokračují tenké větvičky',()=>{
  for(const type of ['smrk','borovice','briza','dub','buk']){
    const x=-21,z=-6,y=elevation(x,z),h=15
    const t={type,x,z,y,h,r:.31}
    const at=v=>new Vector3(x-.82*v,y+h*v,z+.43*v*v)
    const wood=new Surface(),tips=new Surface(),starts=[]
    const crown={spray(slot,point){starts.push(point)}}
    canopy(t,wood,crown,tips,tips,at,type==='borovice'?.6:.24,2.1,random(453),[1,.9,.82],.5)
    wood.points=Array.from({length:wood.pos.length/3},(_,i)=>new Vector3().fromArray(wood.pos,i*3))
    assert.ok(starts.length>100)
    for(const p of starts)assert.ok(nearWood(wood,p),type)
    const top=type==='smrk'?tips:wood
    assert.ok(top.pos.some((height,i)=>i%3===1&&height>y+h),type)
  }
})
