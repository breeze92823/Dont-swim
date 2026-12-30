// The test page (game.html, development only): the game without the hub, the server or Bloxity.
//   ?q=Low|Medium|High   ?auto=safe|normal|risky   ?level=easy|medium|hard   ?worm=0   ?stage=3   ?dark   ?lag=80 (ms each way)   ` hides the numbers
import { NoToneMapping, SRGBColorSpace, WebGLRenderer } from 'three'
import { COARSE_POINTER } from '../../config.js'
import { createQuality } from '../../hub/quality.js'
import { install } from '../../input.js'
import { installTouch } from '../../touch.js'
import { newProfile } from '../../shared/rules.js'
import { createGame } from '../index.js'
import { soloLink } from '../link.js'

const params = new URLSearchParams(location.search)
const renderer = new WebGLRenderer({ antialias: !COARSE_POINTER, powerPreference: 'high-performance', stencil: false })
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = NoToneMapping
document.body.prepend(renderer.domElement)
install(renderer.domElement)
installTouch()

const stage = Number(params.get('stage')) || 1
const profile = newProfile()
profile.game.highest = profile.game.cleared = stage
profile.coins = Number(params.get('coins')) || 0
const link = soloLink({ level: ['easy', 'medium', 'hard'].includes(params.get('level')) ? params.get('level') : 'easy', withWorm: params.get('worm') !== '0', beast: params.has('beast'), lightsOut: params.has('dark'), profile, stage, lag: Number(params.get('lag')) || 0 })
const game = createGame({ renderer, link, seed: 5 })
const quality = createQuality(renderer, (preset, name) => {
  game.setQuality(preset, name === 'High' && !COARSE_POINTER)
  game.resize()
})
quality.set(params.get('q') || (COARSE_POINTER ? 'Medium' : 'High'))
game.debug.overlay.show()

let last = performance.now()
renderer.setAnimationLoop((now) => {
  quality.frame(Math.min(0.1, Math.max(0.0001, (now - last) / 1000)))
  last = now
  game.frame(now)
})
if (params.get('auto')) game.debug.auto(params.get('auto'))
window.__game = Object.assign(Object.create(null, Object.getOwnPropertyDescriptors(game.debug)), { game, renderer, quality })
