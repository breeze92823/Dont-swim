// The keeper's counter, the wall shop and the backpack. Opened only by the player. Every button asks
// the server (link 'deal'); what is shown comes from the shared price list and the player's save.
import '../../ui/style.css'
import { releaseAll } from '../../input.js'
import { EQUIPMENT, GEAR, MEDIC, RARITY, UPGRADES, UPGRADE_LEVELS } from '../../shared/economy.js'
import { doublePrice, upgradePrice } from '../../shared/game/campaign.js'
import { owns } from '../../shared/rules.js'
import { ICON, fmt, h, hms } from '../../ui/dom.js'
import { prefs, setPref } from '../../prefs.js'
import { GAME_ICON } from './icons.js'

const SHOP = { gear: 'Gear', upgrades: 'Upgrades', medic: 'Supplies', equipment: 'Equipment' }
const BAG = { medic: 'Supplies', equipment: 'Equipment', journal: 'Journal', options: 'Options' }

// ctx: { profile(), icon(id) -> url, send(type, m), play(sound), say(text), onChange(open), extra: { kind: (api) => { title, tabs?, render } } }
export function createWindows(ctx) {
  let open = null // { kind, tab, shade, body, coins, tabs }

  function close(quiet) {
    if (!open) return
    const { shade } = open
    open = null
    shade.classList.add('bye')
    setTimeout(() => shade.remove(), 150)
    if (!quiet) ctx.play('no')
    ctx.onChange(false)
  }
  function show(kind, tab) {
    if (open?.kind === kind && (!tab || open.tab === tab)) return close()
    open?.shade.remove()
    const extra = ctx.extra?.[kind]
    const names = kind === 'shop' ? SHOP : kind === 'bag' ? BAG : null
    const coins = h('div.coins', { html: ICON.coin }, h('span.ol'))
    const body = h('div.body')
    const tabs = names && h('div.tabs', { role: 'tablist' }, Object.entries(names).map(([id, label]) => h('button.tab', { 'data-tab': id, onclick: () => pick(id) }, label)))
    const title = extra?.title ?? { shop: "The Keeper's Counter", bag: 'Backpack' }[kind]
    const win = h('div.win', { role: 'dialog', ariaLabel: title }, h('header', {}, h('h2.ol', {}, title), coins, h('button.btn.red.x', { ariaLabel: 'Close', onclick: () => close() }, '✕')), tabs, body)
    const shade = h('div.shade.g-shade', { onclick: (e) => e.target === shade && close() }, win)
    document.body.append(shade)
    open = { kind, tab: tab ?? (names ? Object.keys(names)[0] : ''), shade, body, coins, tabs }
    releaseAll()
    document.exitPointerLock?.()
    ctx.play('click')
    ctx.onChange(true)
    render()
  }
  function pick(tab) {
    if (open.tab === tab) return
    open.tab = tab
    ctx.play('click')
    open.body.scrollTop = 0
    render()
  }
  function render() {
    if (!open) return
    const p = ctx.profile()
    if (!p) return
    open.coins.lastChild.textContent = fmt(p.coins)
    for (const t of open.tabs?.children ?? []) {
      t.classList.toggle('on', t.dataset.tab === open.tab)
      if (t.dataset.tab === open.tab) t.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    }
    const keep = open.body.scrollTop
    const extra = ctx.extra?.[open.kind]
    const made = extra ? extra.render(p, api) : open.kind === 'shop' ? shop[open.tab](p) : bag[open.tab](p)
    open.body.replaceChildren(...[made].flat().filter(Boolean))
    open.body.scrollTop = keep
  }

  // A button that asks the server and waits for its answer. enough: false shakes it instead.
  function ask(spec, children, type, message, enough = true, why = 'Not enough Coins') {
    const b = h(spec, {
      onclick() {
        if (!enough) {
          ctx.play('no')
          b.classList.remove('no')
          void b.offsetWidth
          b.classList.add('no')
          return ctx.say(why)
        }
        b.disabled = true
        setTimeout(() => (b.disabled = false), 1500)
        ctx.play('click')
        ctx.send(type, message)
      },
    }, children)
    return b
  }
  const price = (n) => [h('span', { html: ICON.coin, style: { display: 'contents' } }), fmt(n)]
  const deal = (p, n, m) => ask('button.btn.gold', price(n), 'deal', m, p.coins >= n)
  const card = (icon, r, name, desc, tag, action, on) => h(`div.card${on ? '.on' : ''}`, { style: { '--r': RARITY[r].color } }, icon, h('b.ol', {}, name), h('small.ol', {}, desc), tag && h('span.tagline.ol', {}, tag), action)
  const picture = (id) => (GAME_ICON[id] ? h('span.g-pic', { html: GAME_ICON[id] }) : h('img', { src: ctx.icon(id), alt: '', draggable: false }))
  const grid = (cards) => h('div.grid', {}, cards)

  const wear = (p, id) => {
    const it = EQUIPMENT[id]
    const on = p[it.slot] === id
    const have = owns(p, 'equipment', id)
    const action = have ? ask(`button.btn.${on ? 'red' : 'green'}`, on ? 'Take off' : 'Equip', 'deal', { do: 'equip', kind: 'equipment', id }) : it.price ? deal(p, it.price, { do: 'buy', kind: 'equipment', id }) : h('button.btn', { disabled: true }, 'In crates')
    return card(picture(id), it.rarity, it.name, it.desc, '', action, on)
  }
  const shop = {
    gear: (p) => grid([
      ...Object.entries(GEAR).map(([id, it]) => {
        const n = p.game.gear[id] ?? 0
        const full = it.use === 'stack' && n + it.give > it.most
        const action = it.use === 'own' && n ? h('button.btn', { disabled: true }, 'Yours') : full ? h('button.btn', { disabled: true }, 'Full') : deal(p, it.price, { do: 'gear', id })
        return card(picture(id), it.rarity, it.name, it.desc, it.use === 'stack' && n ? `You have ${n}` : '', action)
      }),
      card(picture('double'), 'rare', '2x Coins', 'Stages pay double for 30 minutes of play.', p.game.double ? `${hms(p.game.double * 1000)} left` : '', deal(p, doublePrice(p.game), { do: 'gear', id: 'double' })),
    ]),
    upgrades: (p) => [
      h('p.note.ol', {}, 'Yours for ever, in every stage.'),
      grid(Object.entries(UPGRADES).map(([id, u]) => {
        const level = p.game.up[id] ?? 0
        const now = Math.round(level * u.per * 100)
        const action = level >= UPGRADE_LEVELS ? h('button.btn', { disabled: true }, 'Best') : deal(p, upgradePrice(id, level), { do: 'upgrade', id })
        return h('div.card', { style: { '--r': '#4db4ff' } }, picture(id), h('b.ol', {}, u.name), h('small.ol', {}, u.desc), h('div.g-pips', {}, Array.from({ length: UPGRADE_LEVELS }, (_, i) => h(`i${i < level ? '.on' : ''}`))), h('span.tagline.ol', {}, `+${now}${u.unit}`), action)
      })),
    ],
    medic: (p) => [grid(Object.entries(MEDIC).map(([id, it]) => card(picture(id), it.rarity, it.name, it.desc, p.medic[id] ? `You have ${p.medic[id]}` : '', deal(p, it.price, { do: 'buy', kind: 'medic', id })))), ctx.videoRow(p, api)],
    equipment: (p) => grid(Object.keys(EQUIPMENT).map((id) => wear(p, id))),
  }
  const empty = (text) => h('div.empty.ol', {}, text)
  const bag = {
    journal: (p) => ctx.journal(p),
    // Only what Boxity's own menu does not have.
    options() {
      const choice = (label, key) => {
        const seg = h('div.seg', {}, [true, false].map((v) => h(`button.tab${prefs[key] === v ? '.on' : ''}`, { onclick: () => (ctx.play('click'), setPref(key, v), render()) }, v ? 'On' : 'Off')))
        return h('div.set.ol', {}, label, seg)
      }
      const volume = h('input', { type: 'range', min: 0, max: 100, step: 5, ariaLabel: 'Sound effects' })
      volume.value = prefs.sfx
      const fill = () => volume.style.setProperty('--v', `${volume.value}%`)
      volume.oninput = () => (fill(), setPref('sfx', Number(volume.value)))
      fill()
      return [h('label.set.ol', {}, 'Sound effects', volume), choice('Reduced motion', 'calm'), choice('Sound captions', 'captions'), choice('Auto quality', 'autoQuality')]
    },
    medic(p) {
      const ids = Object.keys(MEDIC).filter((id) => p.medic[id])
      if (!ids.length) return empty('No supplies. The keeper sells some.')
      return grid(ids.map((id) => card(picture(id), MEDIC[id].rarity, MEDIC[id].name, id === 'lifebuoy' ? 'Offered to you when the worm gets you.' : MEDIC[id].desc, `x${p.medic[id]}`, id === 'lifebuoy' ? null : ask('button.btn.green', 'Use', 'use', { id }))))
    },
    equipment: (p) => (p.equipment.length ? grid(p.equipment.map((id) => wear(p, id))) : empty('No equipment yet. The keeper sells some.')),
  }

  // What came out of a chest.
  function prize(icon, title, line, color = '#ffc72b', seconds = 2.3) {
    const inner = h('div.prize-in', {}, h('span.g-pic.item', { html: icon }), h('h2.ol', {}, title), h('p.ol', {}, line))
    if (!icon.startsWith('<svg')) inner.replaceChild(h('img.item', { src: icon, alt: '' }), inner.firstChild)
    const el = h('div.prize.g-prize', { style: { '--r': color }, onclick: () => el.remove() }, inner)
    document.body.append(el)
    setTimeout(() => el.remove(), seconds * 1000)
  }
  const onEscape = (e) => {
    if (e.code !== 'Escape' || !open) return
    e.stopImmediatePropagation() // or the hub would open Boxity's menu as well
    close()
  }
  window.addEventListener('keydown', onEscape, true)
  const api = {
    show, close, render, prize, ask, price, card, grid, picture,
    isOpen: () => !!open,
    kind: () => open?.kind,
    dispose() {
      window.removeEventListener('keydown', onEscape, true)
      close(true)
      for (const e of document.querySelectorAll('.g-shade, .g-prize')) e.remove()
    },
  }
  return api
}
