// After being caught: our own card in the middle of the screen, its button held back by Bloxity's
// countdown. The player comes back only when Bloxity says so (docs: Death screen). Outside Bloxity
// the countdown is over at once.
import { sdk } from '../../bloxity.js'
import { h } from '../../ui/dom.js'

const heart = '<svg viewBox="0 0 24 22"><path d="M12 21C4 15 1 11 1 6.500 1 3 3.600 1 6.500 1 9 1 11 2.500 12 4.500 13 2.500 15 1 17.500 1 20.400 1 23 3 23 6.500 23 11 20 15 12 21z"/></svg>'
export const hearts = (n, of) => Array.from({ length: of }, (_, i) => h(`i.g-heart${i < n ? '' : '.lost'}`, { html: heart }))

function deathScreen() {
  try {
    const s = sdk()?.deathScreen?.show()
    if (s) return s
  } catch {
    // Play on without it.
  }
  return { onCountdown: (fn) => (fn(0), () => {}), respawn: () => true }
}

export function createDeath(root, { back }) {
  const button = h('button.g-again', { onclick: () => press() })
  const row = h('div.g-hearts.big')
  const line = h('p')
  const title = h('b')
  const extra = h('div.g-saves')
  const card = h('div.g-death', { hidden: true }, title, row, line, extra, button)
  root.append(card)
  let death = null
  let off = null
  let label = ''
  let owned = []

  function press() {
    // false while the countdown is running: nothing else may bring the player back.
    if (!death?.respawn()) return
    close()
    back()
  }
  function close() {
    off?.()
    death = off = null
    card.hidden = true
    root.classList.remove('is-dead')
  }
  return {
    get open() {
      return !!death
    },
    press,
    // Out of sight while a video plays and its token is checked; back only if it did not count.
    hide: (on) => (card.style.visibility = on ? 'hidden' : ''),
    // Other ways back, right where it happened. saves: [{ label, use, video }]. One that is owned waits
    // for the countdown like the normal way; a video does not (docs: Revive & video items).
    show({ left, of, out, saves = [] }) {
      owned = []
      extra.replaceChildren(...saves.map((s) => {
        const b = h('button.g-again.blue', { onclick: () => (s.video ? s.use() : death?.respawn() && (close(), s.use())) }, s.label)
        if (!s.video) owned.push(b)
        return b
      }))
      title.textContent = 'The worm got you'
      row.replaceChildren(...hearts(left, of))
      line.textContent = out ? 'That was your last heart. Back to the start of the stage (in long stages: half way), with full hearts. You keep your Coins, stars and items.' : left === 1 ? 'One heart left.' : `${left} hearts left.`
      label = out ? 'Start again' : 'Try again'
      card.hidden = false
      card.style.visibility = ''
      root.classList.add('is-dead')
      death = deathScreen()
      off = death.onCountdown((n) => {
        button.textContent = n > 0 ? `${label} in ${n}` : label
        button.disabled = n > 0
        for (const b of owned) b.disabled = n > 0
      })
    },
    // Left while dead (reset from Bloxity's menu, back to the hub): no respawn is owed.
    cancel() {
      if (!death) return
      try {
        sdk()?.deathScreen?.hide()
      } catch {
        // Nothing to close.
      }
      close()
    },
  }
}
