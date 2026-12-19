const el = id => document.getElementById(id)
const live = el('live')
const tiles = [...document.querySelectorAll('[data-show]')]
let current = 0

function forestOnly(on) {
  live.querySelector('.scene').inert = on
  live.classList.toggle('clean', on)
  el('clear').setAttribute('aria-pressed', String(on))
  el('clear').setAttribute('aria-label', on ? 'Ukázat menu' : 'Jen les')
  el('clear').querySelector('span').textContent = on ? 'Menu' : 'Jen les'
}
function select(number) {
  const old = current
  current = number
  el('home').classList.toggle('overview', !number)
  el('choices').hidden = !!number
  live.hidden = el('review').hidden = !number
  if (number) {
    live.className = 'v' + number
    if (live.querySelector('.scene').inert) live.classList.add('clean')
    el('review').querySelector('output').textContent = '0' + number + '   ' + names[number - 1]
    if (!old) el('back').focus({preventScroll:true})
  } else {
    forestOnly(false)
    if (old) tiles[old - 1].focus({preventScroll:true})
  }
}
function change(step) { select((current - 1 + step + names.length) % names.length + 1) }
tiles.forEach(tile => tile.onclick = () => select(Number(tile.dataset.show)))
el('prev').onclick = () => change(-1)
el('next').onclick = () => change(1)
el('back').onclick = () => select(0)
el('clear').onclick = () => forestOnly(!live.classList.contains('clean'))
window.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || el('home').hidden || !el('loading').hidden ||
      el('dialog').open || document.fullscreenElement || e.defaultPrevented) return
  if (/^[1-4]$/.test(e.key)) select(Number(e.key))
  else if (current && e.key === 'ArrowRight') change(1)
  else if (current && e.key === 'ArrowLeft') change(-1)
  else if (current && e.key === 'Escape') select(0)
})
