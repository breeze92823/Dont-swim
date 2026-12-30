// h('button.btn.green', { onclick }, 'text', child): a small element builder. Text is always text,
// never markup, so player names are safe.
export function h(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split('.')
  const el = document.createElement(tag || 'div')
  if (classes.length) el.className = classes.join(' ')
  for (const k in props) {
    if (k === 'html') el.innerHTML = props[k]
    else if (k === 'style') for (const s in props.style) el.style.setProperty(s, props.style[s])
    else if (k in el) el[k] = props[k]
    else el.setAttribute(k, props[k])
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false))
  if (tag === 'button') el.type = 'button'
  return el
}

const O = 'stroke="#14161f" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"'
const svg = (inner) => `<svg viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`
export const ICON = {
  coin: svg(`<circle cx="32" cy="32" r="27" fill="#f3a60d" ${O}/><circle cx="32" cy="30" r="22" fill="#ffd23f"/><circle cx="32" cy="32" r="17" fill="#f5b51f"/><path d="m32 18 4.2 9 9.8 1.1-7.3 6.7 2 9.7-8.7-4.9-8.7 4.9 2-9.7-7.3-6.7 9.8-1.1z" fill="#fff2a6"/>`),
  gear: svg(`<path d="m27 5h10l1.6 7.4 6.2 2.6 6.4-4.1 7 7-4.1 6.4 2.6 6.2L64 32l-7.3 1.5-2.6 6.2 4.1 6.4-7 7-6.4-4.1-6.2 2.6L37 59H27l-1.6-7.4-6.2-2.6-6.4 4.1-7-7 4.1-6.4-2.6-6.2L0 32l7.3-1.5 2.6-6.2-4.1-6.4 7-7 6.4 4.1 6.2-2.6z" fill="#5fc0ee" ${O}/><circle cx="32" cy="32" r="10" fill="#1c2b45" ${O}/>`),
  plus: svg(`<path d="M24 8h16v16h16v16H40v16H24V40H8V24h16z" fill="#fff" ${O}/>`),
  basket: svg(`<path d="M17 28 24 8h17l7 20" fill="none" stroke="#14161f" stroke-width="11" stroke-linejoin="round"/><path d="M17 28 24 8h17l7 20" fill="none" stroke="#69a7e6" stroke-width="5" stroke-linejoin="round"/><path d="M5 25h54l-7 33H12z" fill="#ee2f3c" ${O}/><path d="M4 22h56v9H4z" fill="#ff5c62" ${O}/><path d="m20 37 2 15M32 37v15M44 37l-2 15" fill="none" stroke="#a5101f" stroke-width="4" stroke-linecap="round"/><path d="M10 26h20" stroke="#ffb3b0" stroke-width="3" stroke-linecap="round"/>`),
  bag: svg(`<path d="M23 12c0-9 18-9 18 0" fill="none" stroke="#14161f" stroke-width="10"/><path d="M23 12c0-9 18-9 18 0" fill="none" stroke="#ffc22e" stroke-width="4"/><path d="M11 30c0-28 42-28 42 0v28H11z" fill="#ec3b25" ${O}/><path d="M15 22c5-13 29-13 34 0" fill="none" stroke="#ff8a6a" stroke-width="4" stroke-linecap="round"/><path d="M17 34h30v20H17z" fill="#ffc22e" ${O}/><path d="M17 41h30" stroke="#14161f" stroke-width="3"/><path d="M28 38h8v8h-8z" fill="#fff" stroke="#14161f" stroke-width="3"/><path d="M7 38v16M57 38v16" stroke="#14161f" stroke-width="9" stroke-linecap="round"/><path d="M7 38v16M57 38v16" stroke="#b3230f" stroke-width="3" stroke-linecap="round"/>`),
}
export const fmt = (n) => (n >= 1e6 ? `${(Math.floor(n / 1e4) / 100).toLocaleString('en')}M` : Math.floor(n).toLocaleString('en'))
export function hms(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const d = Math.floor(s / 86400)
  const hh = Math.floor((s % 86400) / 3600)
  const mm = Math.floor((s % 3600) / 60)
  if (d) return `${d}d ${hh}h ${mm}m`
  return hh ? `${hh}h ${mm}m` : `${mm}:${String(s % 60).padStart(2, '0')}`
}
