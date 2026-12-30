// THE HAND-OFF between the hub and the match (the pool levels, built separately).
//
//   setMatchRunner(async (match, finish, { renderer }) => { ... })
//       Call once at start-up from the match code. It is run on every party member's client when their
//       party teleports, with the hub already asleep and its GPU memory freed.
//       match  = { game: the id of the game they have a place in (net.openGame), missing when there is none,
//                  mode: 'normal' | 'lightsOut' | 'monster', difficulty: 'easy' | 'medium' | 'hard',
//                  lightsOut: boolean, partyId: string, players: [{ id, name, leader }] }
//       finish = returnToHub, below.  renderer = the hub's THREE.WebGLRenderer, free to use until then.
//
//   startMatch(match)         hub -> match. Called by the hub only.
//   returnToHub(outcome)      match -> hub. Clean up your own scene first, then call it once:
//       outcome = { result: 'win' | 'lose' | 'quit', coinsEarned: number, wins?: number, time: seconds }
//       The server does the paying: it bounds the numbers by MATCH_REWARDS (src/shared/economy.js) and
//       adds the win itself, so `wins` is informational. In production it ignores outcomes reported by
//       a browser until match server code calls HubRoom.finishMatchFor() (see the backend's
//       src/constants.ts, CLIENT_RESULTS).
import { net } from './net/net.js'
import * as bloxity from './bloxity.js'
import { audio } from './audio/audio.js'

let runner = null
let hooks = null // { renderer, sleep(match), wake(outcome) } from the hub
let current = null

export const setMatchRunner = (fn) => (runner = fn)
export const connectHub = (h) => (hooks = h)
export const inMatch = () => !!current

export async function startMatch(match) {
  if (current) return
  current = match
  await hooks.sleep(match) // the teleport transition
  bloxity.gameplay(true)
  bloxity.screen('gameplay') // the door's 'lobby' banners would otherwise stay up for the whole match
  await (runner ?? placeholder)(match, returnToHub, { renderer: hooks.renderer })
}

export function returnToHub(outcome = {}) {
  if (!current) return
  current = null
  bloxity.gameplay(false)
  net.send('returnToHub', { result: 'quit', coinsEarned: 0, wins: 0, time: 0, ...outcome })
  hooks.wake(outcome)
}

// Stands in until the match exists.
async function placeholder(match, finish) {
  audio.music('waiting')
  const el = document.createElement('div')
  el.className = 'placeholder'
  const title = match.mode === 'monster' ? 'Monster game' : `${match.difficulty} ${match.lightsOut ? 'lights out' : ''}`
  el.innerHTML = `
    <div class="placeholder-card">
      <h1></h1>
      <p>The pool is still being filled. This level is coming soon!</p>
      <p class="who"></p>
      <button class="btn green" data-back>Return to Hub</button>
      ${import.meta.env.DEV ? '<button class="btn blue" data-win>Test: win</button>' : ''}
    </div>`
  el.querySelector('h1').textContent = title
  el.querySelector('.who').textContent = match.players.map((p) => p.name).join(', ')
  document.body.append(el)
  const close = (outcome) => {
    el.remove()
    audio.play('click')
    finish(outcome)
  }
  el.querySelector('[data-back]').onclick = () => close({ result: 'quit', coinsEarned: 0, wins: 0, time: 0 })
  const win = el.querySelector('[data-win]')
  if (win) win.onclick = () => close({ result: 'win', coinsEarned: 80, wins: 1, time: 40 + Math.random() * 30 })
}
