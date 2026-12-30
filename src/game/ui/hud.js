// The game's heads-up display. The middle of the screen stays clear.
import './game.css'
import * as bloxity from '../../bloxity.js'
import { ICON, fmt, h } from '../../ui/dom.js'
import { GAME_ICON, STAR, drink, heal, tank } from './icons.js'
import { createDeath, hearts } from './death.js'

const PEBBLE = '<svg viewBox="0 0 32 24"><path d="M3 15 8 6l9-3 9 4 3 8-5 6-13 1z" fill="#b9c6c3" stroke="#11151b" stroke-width="2.4" stroke-linejoin="round"/><path d="m9 9 7-3 6 3" fill="none" stroke="#e6efec" stroke-width="2" stroke-linecap="round"/></svg>'

export const FLARE_ICON = '<svg viewBox="0 0 32 32"><path d="m9 29 9-16 5 3-9 16z" fill="#e0264e" stroke="#11151b" stroke-width="2" stroke-linejoin="round" transform="translate(-1 -2)"/><path d="M22 3c4 4 6 7 4 11-2 3-7 2-8-1-1-4 3-5 4-10z" fill="#ffb03a" stroke="#11151b" stroke-width="2" stroke-linejoin="round"/></svg>'

export const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(3).padStart(6, '0')}`

export function createHud(act) {
  const time = h('div.g-time', {}, '0:00.000')
  const title = h('div.g-title')
  const air = h('div.g-bar.air', {}, h('i'))
  const stamina = h('div.g-bar.stamina', {}, h('i'))
  const hint = h('div.g-hint', { hidden: true })
  const life = h('div.g-hearts')
  const fear = h('div.g-fear')
  const locks = h('div.g-locks', { hidden: true })
  const dark = h('div.g-dark')
  const slot = (key, icon, id) => {
    const el = h(`div.g-item${id ? '.tap' : ''}`, { hidden: true }, h('u', {}, key), h('span', { html: icon }), h('b'))
    if (id) el.addEventListener('pointerdown', (e) => (e.preventDefault(), act.item?.(id)))
    return el
  }
  const items = { pebble: slot('1', PEBBLE), flare: slot('2', FLARE_ICON), heal: slot('3', heal, 'heal'), drink: slot('4', drink, 'drink'), gadget: slot('5', GAME_ICON.hook, 'gadget') }
  const looks = { drink, tank, hook: GAME_ICON.hook, bubble: '<svg viewBox="0 0 32 32"><circle cx="13" cy="18" r="10" fill="#a9ecff" stroke="#11151b" stroke-width="2.200"/><circle cx="25" cy="9" r="5" fill="#d9f7ff" stroke="#11151b" stroke-width="2.200"/></svg>' }
  const bar2 = h('div.g-items', {}, Object.values(items))
  const goal = h('div.g-goal', { hidden: true })
  const caps = h('div.g-caps', { hidden: true, ariaLive: 'polite' })
  let capsOff = 0
  // A video for something, off to the side; never starts by itself.
  const offerText = h('span')
  const offer = h('div.g-offer', { hidden: true }, h('button.g-yes', { onclick: () => act.offer?.() }, h('i', { html: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="3" fill="#fff"/><path d="m10 9 5 3-5 3z" fill="#d83a20"/></svg>' }), offerText), h('button.g-x', { ariaLabel: 'No thanks', onclick: () => act.noOffer?.() }, '✕'))
  const purse = h('div.g-coins', { html: ICON.coin }, h('span', {}, '0'))
  const side = h('div.g-side', {}, h('button', { ariaLabel: 'Shop', html: ICON.basket, onclick: () => act.shop?.() }), h('button', { ariaLabel: 'Backpack', html: ICON.bag, onclick: () => act.bag?.() }))
  let shownCoins = 0
  const prompt = h('button.g-prompt', { hidden: true, onclick: () => act.use() })
  const banner = h('div.g-banner')
  const root = h('div', { id: 'game-ui' }, h('div.g-frame'), fear, dark, time, locks, life, title, h('div.g-dot'), h('div.g-bars', {}, air, stamina), bar2, purse, goal, caps, offer, side, prompt, hint, banner)
  const net = h('div.g-net', { hidden: true })
  // Back to the hub: asks once more, because it ends the run.
  let sure = 0
  let reached = 1
  const home = h('button.g-home', { ariaLabel: 'Back to the hub', onclick() {
    if (sure) return act.leave()
    home.textContent = reached > 1 ? 'Leave? You start at Stage 1 again' : 'Leave?'
    home.classList.add('sure')
    sure = setTimeout(() => {
      sure = 0
      home.textContent = 'Hub'
      home.classList.remove('sure')
    }, 4000)
  } }, 'Hub')
  if (act.leave) root.append(home)
  root.append(net)
  document.body.append(root)
  const death = createDeath(root, { back: act.back })

  // Bloxity draws its toolbar and chat at the top left; on narrow phones the toolbar is the whole top.
  const off = bloxity.onReservedAreas((areas) => {
    const bar = areas.find((a) => a.id === 'toolbar')
    const covers = bar && bar.left + bar.width > innerWidth / 2 - 72
    root.style.setProperty('--g-top', covers ? `${Math.ceil(bar.top + bar.height)}px` : '0px')
  })
  const bar = (el, v, warn) => {
    el.classList.toggle('show', v < 0.995)
    el.classList.toggle('warn', warn)
    el.firstChild.style.transform = `scaleX(${v})`
  }
  let shownHint = ''
  return {
    root,
    death,
    setHearts(n, of) {
      life.replaceChildren(...hearts(n, of))
    },
    // counts: { pebble, flare }; on: the one a click throws
    setItems(counts, on) {
      for (const k in items) {
        items[k].hidden = !counts[k]
        items[k].classList.toggle('wait', !!counts.wait?.[k])
        items[k].lastChild.textContent = counts[k] > 1 ? counts[k] : ''
        items[k].classList.toggle('on', k === on)
      }
      root.classList.toggle('has-items', Object.keys(items).some((k) => counts[k]))
      for (const k of ['drink', 'gadget']) {
        const look = counts.looks?.[k]
        if (!look || items[k].dataset.look === look) continue
        items[k].dataset.look = look
        items[k].children[1].innerHTML = looks[look]
      }
    },
    setCoins(n) {
      if (n === shownCoins) return
      const more = n > shownCoins
      shownCoins = n
      purse.lastChild.textContent = fmt(n)
      if (!more) return
      purse.classList.remove('up')
      void purse.offsetWidth
      purse.classList.add('up')
    },
    caption(text) {
      caps.textContent = `[${text}]`
      caps.hidden = false
      clearTimeout(capsOff)
      capsOff = setTimeout(() => (caps.hidden = true), 2200)
    },
    setGoal(text) {
      if (goal.textContent === text) return
      goal.textContent = text
      goal.hidden = !text
    },
    setOffer(text) {
      const t = text ?? ''
      if (offerText.textContent === t) return
      offerText.textContent = t
      offer.hidden = !t
    },
    // The wheels that still bar the way out: open[i] = turned.
    setLocks(open) {
      const k = open.map((o) => (o ? 1 : 0)).join('')
      if (locks.dataset.k === k) return
      locks.dataset.k = k
      locks.hidden = !open.length
      locks.replaceChildren(...open.map((o) => h(`i${o ? '.open' : ''}`)), h('span', {}, open.every(Boolean) ? 'Exit open' : `${open.filter(Boolean).length}/${open.length} valves`))
    },
    // The furthest stage of this run: leaving gives it up.
    setReached: (stage) => (reached = stage),
    setCount: (text) => (time.textContent = text),
    // The shop is only near the keeper.
    setShop: (near) => (side.firstChild.hidden = !near),
    // What F (or a tap) would do here, or ''.
    setPrompt(text, key) {
      const k = text + key
      if (prompt.dataset.k === k) return
      prompt.dataset.k = k
      prompt.hidden = !text
      prompt.replaceChildren(...(key ? [h('u', {}, key)] : []), h('span', {}, text))
    },
    // A stage is behind you: the time, and the routes walked so far.
    showCleared(name, seconds, stars, fresh, coins = 0, title = 'Stage clear!') {
      banner.replaceChildren(h('b', {}, title), h('span', {}, seconds === null ? name : `${name}  ${clock(seconds)}`), h('div.g-stars', {}, stars.map(([route, has]) => h(`i${has ? '.has' : ''}${fresh.includes(route) ? '.new' : ''}`, { html: STAR, title: route }))), ...(coins ? [h('span.g-won', {}, `+${coins} Coins`)] : []))
      title.classList.remove('go')
      banner.classList.remove('go')
      void banner.offsetWidth
      banner.classList.add('go')
    },
    // Something is wrong with the line; '' when it is fine again.
    setNet(text) {
      if (net.textContent === text) return
      net.textContent = text
      net.hidden = !text
    },
    // 0..1: how close the worm is to getting you.
    setFear: (v) => (fear.style.opacity = v.toFixed(2)),
    // 0..1: the light going out as you are pulled under.
    setDark: (v) => (dark.style.opacity = v.toFixed(2)),
    setTime: (s) => (time.textContent = clock(s)),
    setAir: (v) => bar(air, v, v < 0.3),
    setStamina: (v, tired) => bar(stamina, v, tired),
    title(text) {
      title.textContent = text
      title.classList.remove('go')
      void title.offsetWidth
      title.classList.add('go')
    },
    hint(text) {
      if (text === shownHint) return
      shownHint = text
      hint.hidden = !text
      hint.textContent = text
    },
    dispose() {
      off?.()
      death.cancel()
      root.remove()
    },
  }
}
