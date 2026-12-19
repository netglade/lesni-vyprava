import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog,scanVariants,categories} from '../dist/model-catalog.js'
import {buildModel,releaseModel} from '../dist/model-factory.js'
import {readModels} from '../dist/details.js'
import {species} from '../dist/atlas.js'
import {generate} from '../dist/ecology.js'

const data=readFileSync(new URL('../dist/art/les.bin',import.meta.url))
const models=readModels(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
const lib={models,shared:{shade:{value:null}},maps:{}}
scanVariants(models)
const get=id=>catalog.find(e=>e.id===id)

test('Katalog zahrnuje každý druh houby, stromu a každý model z balíčku skenů',()=>{
  assert.equal(new Set(catalog.map(e=>e.id)).size,catalog.length)
  for(const entry of catalog){
    assert.ok(categories[entry.group]&&entry.where&&entry.rule&&entry.source,entry.id)
    assert.ok(entry.variants.length&&entry.variants.every(Boolean),entry.id)
  }
  for(const s of species){
    const e=get(s.id)
    assert.equal(e.name,s.name)
    assert.equal(e.states.includes('base'),s.kind==='jedlá')
    assert.equal(e.states.includes('mold'),['babka','hnedy'].includes(s.id))
  }
  for(const type of new Set(generate(718,9).trees.map(t=>t.type)))assert.equal(get('tree-'+type).type,type)
  for(const [id,list] of Object.entries(models)){
    assert.equal(get(id).variants.length,list.reduce((n,m)=>n+(m.far?2:1),0))
  }
})

test('Modely bez závislosti na HTML canvas mají ve všech variantách platný rozsah a geometrii',()=>{
  for(const e of catalog){
    if(['sign','post','glove','knife'].includes(e.id))continue
    for(const [i,label] of e.variants.entries()){
      const m=buildModel(lib,e,i,e.seed)
      const msg=e.id+' / '+label
      assert.ok(m.triangles>0&&Number.isInteger(m.triangles),msg)
      assert.ok(m.span>0&&Number.isFinite(m.span),msg)
      assert.ok(m.focus.toArray().every(Number.isFinite),msg)
      let count=0
      m.root.traverseVisible(node=>count+=node.geometry?.attributes.position.count||0)
      assert.ok(count>0,msg)
      releaseModel(m)
    }
  }
})

test('Klíč obnoví geometrii modelu i po přegenerování',()=>{
  function points(id,seed){
    const m=buildModel(lib,get(id),0,seed),points=[]
    m.root.traverseVisible(node=>{
      const a=node.geometry?.attributes.position
      if(a)points.push([a.count,...a.array.slice(0,90)])
    })
    releaseModel(m)
    return points
  }
  for(const id of ['smrk','tree-buk','hoof','cone','bilberry','mossbed','windfall']){
    const a=points(id,3719)
    assert.notDeepEqual(points(id,205),a,id)
    assert.deepEqual(points(id,3719),a,id)
  }
})
