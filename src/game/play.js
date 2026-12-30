// One visit to the game: from the hub's teleport until the player is back. Takes the place that the
// hub kept, runs the loop with the hub's renderer, and leaves nothing behind.
import { audio } from '../audio/audio.js'
import { inMatch } from '../match.js'
import * as bloxity from '../bloxity.js'
import { COARSE_POINTER } from '../config.js'
import { createQuality } from '../hub/quality.js'
import { net, playerName } from '../net/net.js'
import { newProfile } from '../shared/rules.js'
import { createGame } from './index.js'
import { gameLink, soloLink } from './link.js'
import { hash } from './players/crowd.js'

let profile = null
net.on('profile', (p) => (profile = p))

async function connect(match) {
  if (match.game && net.status !== 'offline') {
    try {
      return await gameLink(net.openGame)
    } catch (err) {
      console.warn('[game] no game, playing alone:', err?.message ?? err)
    }
  }
  // Nobody to play with and nothing to save to, but the doors still lead somewhere.
  const p = structuredClone(profile ?? newProfile())
  return soloLink({ level: match.difficulty, lightsOut: match.lightsOut, profile: p, name: playerName() })
}

export async function play(match, finish, { renderer }) {
  audio.mute(true)
  const link = await connect(match)
  let over = false
  const game = createGame({ renderer, link, seed: hash(playerName()), leave })
  const quality = createQuality(renderer, (preset, name) => {
    game.setQuality(preset, name === 'High' && !COARSE_POINTER)
    game.resize()
  })
  quality.set(bloxity.settings.graphics_quality)
  const offs = [
    bloxity.onSetting((k, v) => k === 'graphics_quality' && quality.set(v)),
  ]

  let last = performance.now()
  let raf = 0
  function frame(now) {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.1, Math.max(0.0001, (now - last) / 1000))
    last = now
    if (!document.hidden) quality.frame(dt)
    game.frame(now)
  }
  raf = requestAnimationFrame(frame)
  if (import.meta.env.DEV || import.meta.env.VITE_DEV_MODE === 'true') window.__game = Object.assign(Object.create(null, Object.getOwnPropertyDescriptors(game.debug)), { game, renderer, quality })

  async function leave(why = 'quit') {
    if (over) return
    over = true
    await link.leave()
    cancelAnimationFrame(raf)
    for (const f of offs) f?.()
    game.dispose()
    finish({ result: 'quit', why })
    audio.mute(inMatch())
  }
}
