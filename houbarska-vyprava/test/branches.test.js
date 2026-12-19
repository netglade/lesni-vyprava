import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {generate,random} from '../dist/ecology.js'
import {addTree} from '../dist/trees.js'
import {Vector3} from '../dist/vendor/three.module.min.js'
import {barkScans} from '../dist/details.js'

test('Nízko nasazené větve se v ohybu nepřeklápějí ani na krátkém suku',()=>{
  let faces=0,ends=0,collars=0
  // Very short snags, stems with a pronounced ridge and steep sockets.
  for(const [seed,indices] of [[661,[0,5,53,97,122,152,225,325,326,398,622]],[29,[28,53,122,152,326,622]]]){
    const world=generate(seed,9)
    for(const i of indices){
      const tree=world.trees[i],vertices=[],lip=new Map(),blank={pos:[],point(){},quad(){},spray(){},add(){}}
      const ab=new Vector3(),ac=new Vector3(),normal=new Vector3()
      function triangle(a,b,c){
        const A=vertices[a],B=vertices[b],C=vertices[c]
        ab.subVectors(B.p,A.p);ac.subVectors(C.p,A.p)
        normal.copy(A.n).add(B.n).add(C.n)
        assert.ok(ab.cross(ac).dot(normal)>0,'Překlopená plocha u stromu '+i+' ve výpravě '+seed)
        faces++
      }
      const wood={
        pos:[],
        point(x,y,z,nx,ny,nz,u,v,tone,info){
          this.pos.push(x,y,z)
          const p=new Vector3(x,y,z),n=new Vector3(nx,ny,nz)
          assert.ok(Math.abs(n.lengthSq()-1)<1e-5)
          if(info)assert.ok(info.every(h=>h>=0&&h<=1))
          if(tone[0]>3.75&&Math.hypot(u-.5,v-.5)<.1)ends++
          const low=y-tree.y>.82&&y-tree.y<4.6&&u<2
          if(low){
            const key=[x,y,z].join(',')
            if(info?.[0]>0&&info[3]===0)lip.set(key,n)
            // The bark changes direction at the lip. Both UV islands must
            // meet on exactly the same vertices, with the same normals.
            if(!info&&lip.has(key)){
              assert.ok(lip.get(key).distanceTo(n)<1e-6)
              collars++
            }
          }
          vertices.push({p,n,low})
        },
        quad(a,b,c,d){
          if(!vertices[a].low)return
          triangle(a,b,d);triangle(b,c,d)
        }
      }
      addTree(tree,wood,blank,blank,random(seed^Math.imul(i+1,74287)),.33,{shadow(){}},blank)
    }
  }
  assert.ok(faces>5000&&ends>15&&collars>100)
})

test('Barevné mapy kůry mají odpovídající reliéf s výškou v kanálu alfa',()=>{
  assert.equal(new Set(barkScans).size,4)
  for(const key of barkScans){
    const read=s=>readFileSync(new URL('../dist/art/'+key+s+'.webp',import.meta.url))
    const color=read(''),bump=read('-n')
    assert.equal(color.toString('ascii',8,12),'WEBP')
    assert.equal(bump.toString('ascii',8,16),'WEBPVP8X')
    assert.ok(bump[20]&16)
    const offset=color.indexOf('VP8 ')+14
    assert.equal(color.readUInt16LE(offset)&16383,bump.readUIntLE(24,3)+1)
    assert.equal(color.readUInt16LE(offset+2)&16383,bump.readUIntLE(27,3)+1)
  }
})
