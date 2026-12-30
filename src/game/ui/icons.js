// Pictures of what only the game sells. (The hub's items are photographed from their 3D models.)
const O = 'stroke="#11151b" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"'
const svg = (inner) => `<svg viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`
const arrow = `<path d="M46 10v15M39 17l7-8 7 8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
export const GAME_ICON = {
  pebbles: svg(`<path d="m8 46 6-14 14-5 14 6 5 13-7 9H16z" fill="#b9c6c3" ${O}/><path d="m30 28 6-14 12-4 11 7 1 13-8 9H37z" fill="#dbe6e3" ${O}/>`),
  extraFlare: svg(`<path d="m14 58 19-34 10 6-19 34z" fill="#e0264e" ${O}/><path d="M42 6c8 8 12 14 8 22-4 6-14 4-16-2-2-8 6-10 8-20z" fill="#ffb03a" ${O}/><path d="M43 17c3 4 4 7 2 10-2 2-6 1-6-1 0-3 3-4 4-9z" fill="#fff3c2"/>`),
  powerPush: svg(`<path d="M20 34V17a4 4 0 0 1 8 0v13V11a4 4 0 0 1 8 0v19V14a4 4 0 0 1 8 0v18V20a4 4 0 0 1 8 0v22c0 11-7 17-16 17S22 55 18 47l-7-13c-3-6 5-9 9 0z" fill="#ffc94a" ${O}/><path d="M6 12h7M4 22h6M9 4l5 4" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`),
  hook: svg(`<path d="M52 8 28 32" fill="none" stroke="#c98d4a" stroke-width="6"/><path d="M28 28c10 8 10 24-3 26-10 1-15-8-11-15M28 28l-9 1M28 28l5-8" fill="none" stroke="#11151b" stroke-width="11" stroke-linecap="round"/><path d="M28 28c10 8 10 24-3 26-10 1-15-8-11-15M28 28l-9 1M28 28l5-8" fill="none" stroke="#cfd9e2" stroke-width="5" stroke-linecap="round"/>`),
  jetpack: svg(`<rect x="13" y="12" width="16" height="32" rx="8" fill="#ff6a3c" ${O}/><rect x="35" y="12" width="16" height="32" rx="8" fill="#ff6a3c" ${O}/><path d="M29 22h6v12h-6z" fill="#5c7185" ${O}/><path d="M16 46h10l-5 14zM38 46h10l-5 14z" fill="#ffd23e" ${O}/>`),
  doubleJump: svg(`<path d="m32 6 18 18H39v9H25v-9H14z" fill="#7be86a" ${O}/><path d="m32 32 18 18H39v8H25v-8H14z" fill="#4db4ff" ${O}/>`),
  double: svg(`<circle cx="24" cy="38" r="18" fill="#ffc72b" ${O}/><circle cx="40" cy="26" r="18" fill="#ffd951" ${O}/><text x="40" y="34" text-anchor="middle" font-size="22" font-weight="900" fill="#11151b" font-family="sans-serif">x2</text>`),
  swim: svg(`<path d="M6 44c6 0 6-5 12-5s6 5 12 5 6-5 12-5 6 5 12 5" fill="none" stroke="#7fd8ff" stroke-width="6" stroke-linecap="round"/><circle cx="19" cy="24" r="6" fill="#ffd0a0" ${O}/><path d="m25 33 9-12 10 9" fill="none" stroke="#ffd0a0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>${arrow}`),
  stamina: svg(`<path d="M30 5 11 36h14l-5 23 23-32H28z" fill="#ffd23e" ${O}/>${arrow}`),
  air: svg(`<circle cx="24" cy="38" r="16" fill="#a9ecff" ${O}/><circle cx="18" cy="32" r="4" fill="#fff"/><circle cx="40" cy="52" r="7" fill="#a9ecff" ${O}/>${arrow}`),
  quiet: svg(`<path d="M8 26h10l12-11v36L18 40H8z" fill="#cfd9e2" ${O}/><path d="m38 30 16 16M54 30 38 46" stroke="#ff6a5a" stroke-width="6" stroke-linecap="round"/>`),
  coins: svg(`<circle cx="26" cy="36" r="20" fill="#ffc72b" ${O}/><path d="m26 24 4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill="#fff2a6"/>${arrow}`),
  pump: svg(`<path d="M14 58V28h26v30z" fill="#58a5c9" ${O}/><path d="M20 28V16h14v12M27 16V7M16 7h22" fill="none" stroke="#11151b" stroke-width="8"/><path d="M20 28V16h14v12M27 16V7M16 7h22" fill="none" stroke="#cfd9e2" stroke-width="3.400"/><path d="M40 38h10v8" fill="none" stroke="#11151b" stroke-width="9"/><path d="M40 38h10v8" fill="none" stroke="#cfd9e2" stroke-width="4"/><path d="M50 50c3 4 4 6 2 8s-5 0-5-3 2-3 3-5z" fill="#7fd8ff"/>`),
}
export const heal = '<svg viewBox="0 0 32 32"><path d="M11 3h10v8h8v10h-8v8H11v-8H3V11h8z" fill="#ff5a4a" stroke="#11151b" stroke-width="2.400" stroke-linejoin="round"/></svg>'
export const drink = '<svg viewBox="0 0 32 32"><path d="M8 9h16l-2 20H10z" fill="#4db4ff" stroke="#11151b" stroke-width="2.400" stroke-linejoin="round"/><path d="M17 9l3-7" stroke="#11151b" stroke-width="2.400"/><path d="M9 15h14" stroke="#fff" stroke-width="3"/></svg>'
export const tank = '<svg viewBox="0 0 32 32"><rect x="9" y="9" width="14" height="20" rx="6" fill="#7be86a" stroke="#11151b" stroke-width="2.400"/><path d="M16 9V3M11 3h10" stroke="#11151b" stroke-width="2.800"/></svg>'
export const STAR = '<svg viewBox="0 0 24 24"><path d="m12 1.500 3.200 6.800 7.400.9-5.500 5.100 1.500 7.300L12 18l-6.600 3.600 1.500-7.300L1.400 9.200l7.400-.9z"/></svg>'
