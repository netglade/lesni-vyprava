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

test('Jeden push spojí všechny nové body a nabídne jen výsledný soubor i po sloučení větví',()=>{
  const old=addEntry('# Novinky\n','v1.0.94',['Vítr v korunách.'])
  const first=addEntry(old,'v1.0.95',['Plynulejší chůze.','Ostřejší fotky.'])
  const second=addEntry(first,'v1.0.96',['Lehčí větve.','Ostřejší fotky.'])
  const merged=addEntry(second,'v1.0.99',['Rychlejší míření.'])
  const notes=releaseNotes(merged,'v1.0.99','v1.0.94')
  assert.deepEqual(notes.split('\n').filter(line=>line.startsWith('- ')),
    ['- Rychlejší míření.','- Lehčí větve.','- Ostřejší fotky.','- Plynulejší chůze.'])
  assert.doesNotMatch(notes,/Vítr|v1\.0\.9[456]/)
  assert.equal(notes.match(/Lesni-vyprava-v1\.0\.99\.html/g)?.length,1)
  assert.equal(releaseNotes(first,'v1.0.95','v1.0.94'),releaseNotes(first,'v1.0.95'))
})

test('Nejasný rozsah nebo chybný mezilehlý záznam zastaví celé vydání',()=>{
  const log='## v1.0.3\n- Tři\n## v1.0.2\n- Dva\n## v1.0.1\n- Jeden\n'
  for(const previous of ['v1.0.3','v1.0.0'])assert.throws(()=>releaseNotes(log,'v1.0.3',previous))
  assert.throws(()=>releaseNotes(log,'v1.0.2','v1.0.1'))
  for(const bad of ['Dva','- ','- Dva\n## v1.0.2\n- Dva','- A\n- B\n- C\n- D'])
    assert.throws(()=>releaseNotes(log.replace('- Dva',bad),'v1.0.3','v1.0.1'))
})
