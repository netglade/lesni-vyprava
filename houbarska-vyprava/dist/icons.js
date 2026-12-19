const paths = {
  // GitHub Octicons · mark-github-24
  github:'<path fill="white" stroke="none" d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943"/>',
  settings:'<path d="M3 7h6m4 0h8M3 17h10m4 0h4"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  arrow:'<path d="M2 12h20m-7-7 7 7-7 7"/>',
  prev:'<path d="m15 5-7 7 7 7"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  steps:'<g transform="rotate(25 12 12)" fill="currentColor" stroke="none"><path d="M2.8 12.6C2 10.1 2.4 4.7 5.3 3.2 7.7 2 10 3.9 10 6.4c0 2.9-1.6 3.8-1.6 6.2Zm.4 1.7h5.2l.2 1.5c.1 1.7-.5 2.6-2.4 2.6-1.7 0-2.6-1-3-4.1ZM15 15.6c.4-2.1-1.7-3.3-1.7-6.1 0-2.5 2.3-4.3 4.6-3.1 2.8 1.5 3.3 6.7 2.4 9.2Zm5 1.7c-.2 3.1-1.4 4.3-3.1 4.3-1.9 0-2.6-1.1-2.3-2.9l.3-1.4Z"/></g>',
  book:'<path d="M12 6C9 4 5 3.7 2 5v15c3-1.5 7-1 10 1 3-2 7-2.5 10-1V5c-3-1.3-7-1-10 1Zm0 0v15"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2.4-3 4.5M12 17v.1"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 8.5a5 5 0 0 1 0 7M19 5a9.5 9.5 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3Zm13 0 6 6m0-6-6 6"/>',
  full:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  exit:'<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  basket:'<path d="m3 10 2.4 9a2 2 0 0 0 2 1.4h9.2a2 2 0 0 0 2-1.4l2.4-9M2 10h20M6 10l5-7m7 7-5-7M9 13l.5 4m5.5-4-.5 4"/>',
  pause:'<path stroke-width="3.6" d="M8 5v14m8-14v14"/>',
  map:'<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3Zm7-3v15m6-12v15"/>',
  compass:'<circle cx="12" cy="12" r="9.5"/><path d="m16.5 7.5-2.6 6.4-6.4 2.6 2.6-6.4Z"/>',
  pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  duck:'<circle cx="16" cy="5" r="2.4"/><path d="m11 9-5 5 7 2-5 5m4-12 3 4h5M6 14l-2 4H2"/>',
  check:'<path stroke-width="2.6" d="m4 12 5 5L20 6"/>',
  tree:'<path d="m12 2-6 8h3l-5 6h3l-3 3h16l-3-3h3l-5-6h3ZM12 19v3"/>',
  leaf:'<path d="M20 3C18 6 4 2 4 13c0 10 19 10 16-10ZM2 22 15 10"/>',
  rotate:'<path d="M4 9a8.6 8.6 0 1 1-.2 6M4 4v5h5"/>',
  camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  look:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9v.1"/>',
  sign:'<path d="M12 2v3m0 7v10M3 5h14l4 3.5-4 3.5H3z"/>',
  flag:'<path d="M5 22V3q4-2 7 0t8 0v10q-5 2-8 0t-7 0"/>'
}
export const icon = key=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${paths[key]||''}</svg>`
export function setupIcons() {document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))}
