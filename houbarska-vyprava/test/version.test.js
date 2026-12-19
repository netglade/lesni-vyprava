import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gameVersion} from '../scripts/version.mjs'

test('Verze roste po každém commitu a zůstává stejná v mělkém klonu',t=>{
  const dir=mkdtempSync(join(tmpdir(),'lesni-version-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const git=(...args)=>execFileSync('git',args,{cwd:dir,stdio:'pipe'})
  git('init','-q')
  const commit=()=>git('-c','user.name=Test','-c','user.email=test@example.org',
    'commit','--allow-empty','--no-gpg-sign','-m','Version test')
  commit()
  const first=gameVersion(dir)
  assert.match(first,/^v\d+\.\d+\.1$/)
  commit()
  const second=gameVersion(dir)
  assert.equal(second,first.replace(/\.1$/,'.2'))
  git('clone','--depth=1',pathToFileURL(dir).href,'shallow')
  assert.equal(gameVersion(join(dir,'shallow')),second)
})
