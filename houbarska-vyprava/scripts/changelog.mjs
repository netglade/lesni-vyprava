import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {gameVersion} from './version.mjs'

const file=new URL('../../changelog.md',import.meta.url)

export function nextVersion(version){
  return version.replace(/\d+$/,n=>String(Number(n)+1))
}

function bullets(lines){
  if(lines.length<1||lines.length>3||lines.some(line=>!line.trim()||/[\r\n]/.test(line)))
    throw Error('Zadej 1 až 3 neprázdné české body, každý jako samostatný argument.')
  return lines.map(line=>'- '+line.trim())
}

export function addEntry(log,version,lines){
  if(log.split(/\r?\n/).includes('## '+version))
    throw Error('Záznam pro '+version+' už existuje. Zkontroluj změny ostatních vláken.')
  const first=log.search(/^## /m)
  const header=first<0?log:log.slice(0,first)
  const history=first<0?'':log.slice(first)
  return header.trimEnd()+'\n\n## '+version+'\n\n'+bullets(lines).join('\n')+'\n\n'+history
}

export function releaseNotes(log,version,previousVersion){
  // Use the merged changelog. Intermediate commits can share a version or
  // skip numbers when two branches meet. Publish only the final download.
  const entries=log.split(/^## /m).slice(1).map(entry=>entry.trim().split(/\r?\n/))
  const versions=entries.map(([key])=>key)
  const start=versions.indexOf(version)
  if(start<0||versions.lastIndexOf(version)!==start)
    throw Error('V changelog.md chybí jednoznačný záznam pro '+version)
  const end=previousVersion?versions.indexOf(previousVersion):start+1
  if(previousVersion&&(start!==0||end<=start||versions.lastIndexOf(previousVersion)!==end))
    throw Error('Nelze určit rozsah novinek od '+previousVersion+' do '+version)
  const notes=new Set()
  for(const [key,...body] of entries.slice(start,end)){
    if(versions.lastIndexOf(key)!==versions.indexOf(key))throw Error('Duplicitní záznam pro '+key)
    const lines=body.filter(line=>line.trim())
    if(lines.some(line=>!line.startsWith('- ')))throw Error('Každá novinka musí začínat pomlčkou.')
    for(const line of bullets(lines.map(line=>line.slice(2))))notes.add(line)
  }
  const name='Lesni-vyprava-'+version+'.html'
  return '## Co je nového\n\n'+[...notes].join('\n')+
    '\n\n[Hrát online](https://lesni-vyprava.netglade.dev/) · '+
    '[Stáhnout hru pro hraní offline](https://github.com/netglade/lesni-vyprava/releases/download/'+version+'/'+name+')'+
    '\n\nStažený soubor HTML otevři v prohlížeči s podporou WebGL 2. K hraní nepotřebuješ internet.\n'
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2)
  const log=readFileSync(file,'utf8')
  const version=gameVersion()
  if(args[0]==='--notes'){
    let previousVersion
    if(args[1]){
      const previous=execFileSync('git',['show',args[1]+':changelog.md'],{encoding:'utf8'})
      previousVersion=previous.match(/^## (v\d+\.\d+\.\d+)\r?$/m)?.[1]
      if(!previousVersion)throw Error('V předchozím changelogu chybí číslo verze.')
    }
    process.stdout.write(releaseNotes(log,version,previousVersion))
  }
  else if(args[0]==='--version')console.log(version)
  else{
    const next=nextVersion(version)
    writeFileSync(file,addEntry(log,next,args).trimEnd()+'\n')
    console.log('changelog.md — '+next)
  }
}
