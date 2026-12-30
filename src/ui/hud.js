// The heads-up display: everything sits at the edges so the middle of the screen stays clear.
import './style.css'
import * as bloxity from '../bloxity.js'
import { audio } from '../audio/audio.js'
import { COARSE_POINTER } from '../config.js'
import { net } from '../net/net.js'
import { PARTY } from '../shared/economy.js'
import { fmt, h, ICON } from './dom.js'

// act: { shop(), bag(), settings(), startNow(), leave(), prompt() }
export function createHud(act) {
  const press = (fn, sound = 'click') => () => {
    audio.play(sound)
    fn()
  }
  const inviteButton = () => h('button.hud-btn.invite', { onclick: press(invite) }, h('i', { html: ICON.plus }), h('span.ol', {}, 'INVITE FRIENDS'))
  const gear = h('button.hud-btn.gear', { html: ICON.gear, ariaLabel: 'Settings', onclick: press(act.settings) })
  const coinText = h('span.ol', {}, '0')
  const coins = h('div.coins.quiet', { html: ICON.coin })
  coins.append(coinText)
  const event = h('div.event-chip.quiet', { hidden: true })
  const inviteTop = inviteButton()
  const right = h('div.right', { style: { 'pointer-events': 'none' } }, coins, event, inviteTop)
  inviteTop.style.pointerEvents = 'auto'
  const shop = h('button.hud-btn.shop-btn', { html: ICON.basket, ariaLabel: 'Shop', onclick: press(act.shop) })
  shop.append(h('span.key', {}, 'G'))
  const bag = h('button.hud-btn.bag', { html: ICON.bag, ariaLabel: 'Backpack', onclick: press(act.bag) })
  bag.append(h('span.key', {}, 'E'))
  const promptText = h('span')
  const promptPrice = h('span.price')
  const prompt = h('button.btn.blue.prompt', { hidden: true, onclick: () => act.prompt() }, h('span.key', {}, 'F'), promptText, promptPrice)
  const dock = h('div.dock', {}, prompt, bag)
  const goal = h('div.goal.ol.quiet', { hidden: true }, 'Go to the green square')
  const toasts = h('div.toasts.quiet')
  const chip = h('div.net.quiet', { hidden: true })
  const fps = h('div.fps.quiet', { hidden: true })

  const who = h('div.who')
  const time = h('div.time.ol')
  const start = h('button.btn.green', { onclick: press(act.startNow) }, 'START NOW')
  const partyInvite = inviteButton()
  const party = h('div.party', { hidden: true }, partyInvite, who, time, h('div.actions', {}, start, h('button.btn.red', { onclick: press(act.leave) }, 'LEAVE')))

  const root = h('div', { id: 'hud' }, gear, right, shop, dock, party, goal, toasts, chip, fps)
  document.body.append(root)

  // Inside Boxity the platform draws settings and invites itself, and does not allow a second set.
  const inside = bloxity.embedded()
  gear.hidden = inviteTop.hidden = partyInvite.hidden = inside
  bloxity.onReservedAreas((areas) => {
    const bar = inside ? areas.find((a) => a.id === 'toolbar') : null
    const chat = inside ? areas.find((a) => a.id === 'chat') : null
    // Narrow phones: the toolbar spans the screen, so our top row goes under it.
    const covers = bar && bar.left + bar.width > innerWidth - 190
    document.documentElement.style.setProperty('--top', covers ? `${Math.ceil(bar.top + bar.height)}px` : '0px')
    const size = shop.offsetHeight || 80
    const free = chat ? chat.top + chat.height + 8 + size / 2 : 0
    shop.style.top = free > innerHeight / 2 ? `${Math.min(free, innerHeight - size)}px` : ''
  })

  async function invite() {
    const link = bloxity.inviteLink(net.inviteRoom)
    try {
      if (COARSE_POINTER && navigator.share) await navigator.share({ title: "Don't Swim", url: link })
      else {
        await navigator.clipboard.writeText(link)
        toast('Invite link copied!', 'good')
      }
    } catch (err) {
      if (err?.name !== 'AbortError') toast('Could not copy the link', 'bad')
    }
  }

  let shownCoins = 0
  let targetCoins = 0
  let first = true
  let lastSecond = -1
  let partyKey = ''

  function toast(message, tone = '', ms = 2600) {
    for (const t of toasts.children) if (t.textContent === message) t.remove()
    while (toasts.children.length > 2) toasts.firstChild.remove()
    const t = h(`div.toast.ol${tone ? `.${tone}` : ''}`, {}, message)
    toasts.append(t)
    setTimeout(() => {
      t.classList.add('bye')
      setTimeout(() => t.remove(), 260)
    }, ms)
  }

  return {
    toast,
    setCoins(n) {
      if (first) shownCoins = n
      else if (n > targetCoins) {
        coins.classList.remove('pop')
        void coins.offsetWidth
        coins.classList.add('pop')
      }
      first = false
      targetCoins = n
      coinText.textContent = fmt(shownCoins)
    },
    setEvent: (text) => ((event.hidden = !text), (event.textContent = text)),
    setGoal: (on) => (goal.hidden = !on),
    // { text, price } or null
    setPrompt(p) {
      prompt.hidden = !p
      if (!p) return
      promptText.textContent = p.text
      promptPrice.hidden = !p.price
      promptPrice.innerHTML = p.price ? ICON.coin : ''
      if (p.price) promptPrice.append(fmt(p.price))
    },
    // null, or { names, leader (is it me), seconds, status }
    setParty(p) {
      const key = JSON.stringify(p)
      if (key === partyKey) return
      partyKey = key
      party.hidden = !p
      document.body.classList.toggle('in-party', !!p)
      if (!p) return (lastSecond = -1)
      who.textContent = `In party (${p.names.length}/${PARTY.maxPlayers}): ${p.names.join(', ')}`
      const going = p.status === 'teleporting'
      time.textContent = going ? 'TELEPORTING...' : `STARTING IN ${p.seconds}S`
      const hot = !going && p.seconds <= PARTY.hideStartBelow
      start.hidden = !p.leader || hot || going
      time.classList.toggle('hot', hot)
      if (!going && p.seconds !== lastSecond && lastSecond !== -1) audio.play(hot ? 'tock' : 'tick', { gain: hot ? 1 : 0.4 })
      lastSecond = p.seconds
    },
    setNet(status) {
      const text = { connecting: 'Connecting...', reconnecting: 'Reconnecting...', offline: 'Offline (dev)', replaced: 'Open in another window' }[status]
      chip.hidden = !text
      chip.textContent = text ?? ''
    },
    setFps: (text) => ((fps.hidden = !text), (fps.textContent = text)),
    show: (on) => root.classList.toggle('off', !on),
    update(dt) {
      if (shownCoins === targetCoins) return
      const step = Math.max(1, Math.abs(targetCoins - shownCoins) * Math.min(1, dt * 7))
      shownCoins = shownCoins < targetCoins ? Math.min(targetCoins, shownCoins + step) : Math.max(targetCoins, shownCoins - step)
      coinText.textContent = fmt(shownCoins)
    },
  }
}
