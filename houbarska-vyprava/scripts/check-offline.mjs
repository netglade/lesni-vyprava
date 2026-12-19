/** Check packaged assets byte for byte and link the ES module graph in memory.
 * Run with node --experimental-vm-modules scripts/check-offline.mjs.
 */
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {HDRLoader} from '../dist/vendor/HDRLoader.js'
import {gameVersion} from './version.mjs'
const html=readFileSync(process.argv[2]||'../Lesni-vyprava.html','utf8')
const link=html.match(/<a class="gameVersion" href="([^"]+)"[^>]*>([^<]+)<\/a>/)
assert.equal(link?.[1],'https://github.com/netglade/lesni-vyprava/releases')
assert.equal(link[2],gameVersion())
const script=html.match(/<script>([\s\S]+?)<\/script>/)[1]
new vm.Script(script)
const args=script.slice(script.indexOf('})({')+3,script.lastIndexOf(').catch('))
const [art,sources]=JSON.parse('['+args+']')
const modules=new Map()
for(const [name,source] of sources){
  const linked=source.replace(/"local:([^"]+\.js)"/g,(_,dependency)=>{
    assert(modules.has(dependency),name+' imports '+dependency+' before it is defined')
    return JSON.stringify(dependency)
  })
  modules.set(name,new vm.SourceTextModule(linked,{identifier:name}))
}
// VM linking follows static imports only. Also check every lazy entry point.
assert(modules.has('app.js'))
for(const mod of modules.values()){
  if(mod.status==='unlinked')await mod.link(key=>modules.get(key))
}
for (const mod of modules.values())assert.equal(mod.status,'linked')
for (const name of readdirSync('dist/art')){
  const file=readFileSync('dist/art/'+name)
  assert.ok(art['./art/'+name][0],name+' nemá MIME typ')
  assert.deepEqual(Buffer.from(art['./art/'+name][1],'base64'),file)
}
for (const name of readdirSync('dist/vendor').filter(x=>x.endsWith('.woff2'))){
  assert(html.includes(readFileSync('dist/vendor/'+name,'base64')))
}
const hdr=Uint8Array.from(Buffer.from(art['./art/forest.hdr'][1],'base64'))
const env=new HDRLoader().parse(hdr.buffer)
assert(env.width>=1024&&env.height>=512)
assert(!html.match(/<(?:img|script|link) [^>]*(?:src|href)="\.\//))
console.log('Ověřeno '+modules.size+' modulů, textury a písma souhlasí. HDR '+env.width+' × '+env.height+'.')
