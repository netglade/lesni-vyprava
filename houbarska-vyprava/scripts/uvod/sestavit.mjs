// Run with node scripts/uvod/sestavit.mjs. Build a separate, playable offline
// comparison using the portable game without changing its normal entry screen.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { icon } from '../../dist/icons.js'

const here = fileURLToPath(new URL('.', import.meta.url))
const read = (file, encoding = 'utf8') => readFileSync(join(here, file), encoding)
const game = read('../../../Lesni-vyprava.html')

const scenes = [
  ['pesina', 'Po červené'],
  ['koruny', 'V korunách'],
  ['mech', 'První hřib'],
  ['paseka', 'Lesní zápisník']
]
const photos = scenes.map(([key], i) =>
  `.v${i + 1}{--photo:url(data:image/jpeg;base64,${read(key + '.jpg', 'base64')})}`).join('\n')
const mark = '<img alt="" class="seal" src="data:image/svg+xml;base64,' + read('../../dist/emblem.svg', 'base64') + '">'
const arrow = '<svg aria-hidden="true" class="arrow" viewBox="0 0 32 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10H29M20 2l9 8-9 8"/></svg>'
const banner = `
  <div class="scene">
    <div class="menu">
      <div class="brand">
        <svg class="blaze" aria-hidden="true" viewBox="0 0 54 46">
          <path fill="#fffbed" d="M2 2L15 1 36 2 52 1 51 9 52 15 2 14ZM1 31L52 30 51 41 52 44 31 44 26 45 2 44Z"/>
          <path fill="#dd4837" d="M2 16L26 17 51 16 52 29 36 28 1 29Z"/>
        </svg>
        ${mark}${read('vetvicka.svg')}
        <h1>Lesní <span>výprava</span></h1>
      </div>
      <div class="links">
        <button class="start" data-do="start"><i class="boot">${icon('steps')}</i><span>Hurá do lesa</span>${arrow}</button>
        <nav aria-label="Průvodce hrou">
          <button data-do="atlas">${icon('book')}Atlas hub</button>
          <button data-do="help">${icon('help')}Jak hrát</button>
        </nav>
      </div>
    </div>
    <div class="tools">
      <button data-do="sound" aria-label="Vypnout zvuk" title="Vypnout zvuk">${icon('sound')}</button>
      <button data-do="full" aria-label="Celá obrazovka" title="Celá obrazovka">${icon('full')}</button>
    </div>
  </div>`

// The grid uses the same responsive styles as the full menus. Only the live
// screen has game commands, so the preview tiles cannot start or save a trip.
const thumbnail = banner.replace(/ data-do="[^"]+"/g, '').replace('class="start"', 'class="demoStart"')
  .replace('<h1>', '<div class="demoTitle">').replace('</h1>', '</div>')
const grid = scenes.map(([, title], i) => `
  <figure>
    <div inert aria-hidden="true" class="sample v${i + 1}">${thumbnail.replaceAll('birch-leaf', 'birch-leaf-' + i)}</div>
    <figcaption><button data-show="${i+1}"><b>0${i+1}</b>${title}${arrow}</button></figcaption>
  </figure>`).join('')
const selector = `
  <section id="choices" aria-label="Návrhy úvodní obrazovky">
    <header><strong>Lesní výprava</strong><span>Úvodní obrazovka</span></header>
    <div class="reviewGrid">${grid}</div>
  </section>
  <div id="review" hidden>
    <button id="back" aria-label="Všechny návrhy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg><span>Přehled</span></button>
    <div><button id="prev" aria-label="Předchozí návrh">${arrow}</button><output aria-live="polite"></output><button id="next" aria-label="Další návrh">${arrow}</button></div>
    <button id="clear" aria-label="Jen les" aria-pressed="false">${icon('look')}<span>Jen les</span></button>
  </div>`
const home = `<main id="home" class="overview">
  <div id="live" hidden>${banner}</div>
  ${selector}
</main>`
const html = game
  .replace(/<title>.*?<\/title>/, '<title>Lesní výprava · Čtyři úvodní obrazovky</title>')
  .replace('</head>', () => `<style>${photos}\n${read('menu.css')}</style></head>`)
  .replace(/<main id="home">[\s\S]*?<\/main>/, () => home)
  .replace('</body>', () => `<script>const names=${JSON.stringify(scenes.map(x => x[1]))};\n${read('vyber.js')}</script></body>`)
if (!html.includes('id="live"') || html.includes('id="poster"')) throw Error('Zkontroluj titulní obrazovku')
writeFileSync(join(here, '../../../Lesni-vyprava-uvod.html'), html)
