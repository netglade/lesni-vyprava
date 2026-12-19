import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {gameVersion} from './version.mjs'

const file=new URL('../../changelog.md',import.meta.url)

export function nextVersion(version){
  return version.replace(/\d+$/,n=>String(Number(n)+1))
}

function bullets(lines){
  if(lines.length<1||lines.length>3||lines.some(line=>!line.trim()||/[\r\n]/.test(line)))
    throw Error('Zadej 1 až 3 neprázdné české body, každý jako samostatný argument.')
  return lines.map(line=>'- '+line.trim()).join('\n')
}

export function addEntry(log,version,lines){
  if(log.split(/\r?\n/).includes('## '+version))
    throw Error('Záznam pro '+version+' už existuje. Zkontroluj změny ostatních vláken.')
  const first=log.search(/^## /m)
  const header=first<0?log:log.slice(0,first)
  const history=first<0?'':log.slice(first)
  return header.trimEnd()+'\n\n## '+version+'\n\n'+bullets(lines)+'\n\n'+history
}

export function releaseNotes(log,version){
  const entries=log.split(/^## /m).slice(1).filter(entry=>entry.split(/\r?\n/,1)[0]===version)
  if(entries.length!==1)throw Error('V changelog.md chybí jednoznačný záznam pro '+version)
  const lines=entries[0].trim().split(/\r?\n/).slice(1).filter(line=>line.trim())
  if(lines.some(line=>!line.startsWith('- ')))throw Error('Každá novinka musí začínat pomlčkou.')
  const name='Lesni-vyprava-'+version+'.html'
  return '## Co je nového\n\n'+bullets(lines.map(line=>line.slice(2)))+
    '\n\n[Hrát online](https://lesni-vyprava.netglade.dev/) · '+
    '[Stáhnout hru pro hraní offline](https://github.com/netglade/lesni-vyprava/releases/download/'+version+'/'+name+')'+
    '\n\nStažený soubor HTML otevři v prohlížeči s podporou WebGL 2. K hraní nepotřebuješ internet.\n'
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2)
  const log=readFileSync(file,'utf8')
  const version=gameVersion()
  if(args[0]==='--notes')process.stdout.write(releaseNotes(log,version))
  else if(args[0]==='--version')console.log(version)
  else{
    const next=nextVersion(version)
    writeFileSync(file,addEntry(log,next,args).trimEnd()+'\n')
    console.log('changelog.md — '+next)
  }
}
