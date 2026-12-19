import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

const project=new URL('../',import.meta.url)
const {version}=JSON.parse(readFileSync(new URL('package.json',project),'utf8'))

export function gameVersion(cwd=project){
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:'pipe'}).trim()
  // Source ZIPs have no Git history. Keep local play and offline exports usable.
  let shallow
  try{shallow=git('rev-parse','--is-shallow-repository')}
  catch(error){
    if(error.code==='ENOENT'||error.status===128)return 'v'+version
    throw error
  }
  // A shallow CI checkout would otherwise restart the counter on each deploy.
  if(shallow==='true'){
    git('fetch','--unshallow','--filter=tree:0','--no-tags','origin',git('rev-parse','HEAD'))
  }
  const count=git('rev-list','--count','HEAD')
  return 'v'+version.replace(/\.\d+$/,'.'+count)
}

export function versionScript(){
  return `document.querySelector('.gameVersion').textContent=${JSON.stringify(gameVersion())}\n`
}
