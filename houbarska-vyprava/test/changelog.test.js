import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addEntry,nextVersion,releaseNotes} from '../scripts/changelog.mjs'

test('Nové vydání zachová historii a obsahuje jen vlastní body a správný soubor',()=>{
  const previous=addEntry('# Novinky\n','v1.0.99',['V lese jsou mravenci.'])
  const version=nextVersion('v1.0.99')
  assert.equal(version,'v1.0.100')
  const log=addEntry(previous,version,['Nová stezka.','Veverky šplhají.'])
  const notes=releaseNotes(log,version)
  assert.match(notes,/- Nová stezka\.\n- Veverky šplhají\./)
  assert.ok(notes.includes('/releases/download/v1.0.100/Lesni-vyprava-v1.0.100.html'))
  assert.doesNotMatch(notes,/mravenci/)
  assert.equal(releaseNotes(log,'v1.0.99'),releaseNotes(previous,'v1.0.99'))
})

test('Chybějící nebo duplicitní verze a neplatné odrážky se nevydají',()=>{
  const v='v1.0.5',log=addEntry('# Novinky',v,['Větve se hýbou.'])
  assert.throws(()=>addEntry(log,v,['Druhá změna.']))
  assert.throws(()=>releaseNotes(log+log,v))
  assert.throws(()=>releaseNotes(log,'v1.0.6'))
  for(const args of [[],[' '],['A','B','C','D'],['Změna\n## v1.0.6']])
    assert.throws(()=>addEntry('',v,args))
})
