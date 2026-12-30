// Shop, Backpack and Settings, loaded the first time one is opened. Everything shown comes from
// shared/economy.js and the player's profile; every button only asks the server.
import * as bloxity from '../bloxity.js'
import { audio } from '../audio/audio.js'
import { releaseAll } from '../input.js'
import { net } from '../net/net.js'
import { prefs, setPref } from '../prefs.js'
import { CRATES, EQUIPMENT, MEDIC, RARITY, SKINS, VIDEO_ITEMS } from '../shared/economy.js'
import { owns } from '../shared/rules.js'
import { fmt, h, hms, ICON } from './dom.js'

const nameOf = (kind, id) => LISTS[kind][id].name + (kind === 'skin' ? ' Worm' : '')
const LISTS = { medic: MEDIC, equipment: EQUIPMENT, skin: SKINS }
const SHOP = { crates: 'Crates', equipment: 'Equipment', medic: 'Medic', skins: 'Worms' }
const BAG = { equipment: 'Equipment', skins: 'Worms', medic: 'Medic', options: 'Options' }

// ctx: { profile(), icon(id) -> data URL, toast(), onChange(open) }
export function createWindows(ctx) {
  let open = null // { kind, tab, shade, body, coins, tabs }
  let timer = 0

  function close(silent) {
    if (!open) return
    const { shade } = open
    open = null
    clearInterval(timer)
    shade.classList.add('bye')
    setTimeout(() => shade.remove(), 150)
    if (!silent) audio.play('close')
    ctx.onChange(false)
  }

  function show(kind, tab) {
    if (open?.kind === kind && (!tab || open.tab === tab)) return close()
    const swap = !!open
    if (swap) {
      open.shade.remove()
      open = null
      clearInterval(timer)
    }
    const names = { shop: SHOP, bag: BAG }[kind]
    const first = tab ?? (names ? Object.keys(names)[0] : '')
    const coins = h('div.coins', { html: ICON.coin }, h('span.ol'))
    const body = h('div.body')
    const tabs = names && h('div.tabs', { role: 'tablist' }, Object.entries(names).map(([id, label]) => h('button.tab', { 'data-tab': id, onclick: () => pick(id) }, label)))
    const win = h(
      `div.win${kind === 'settings' ? '.small' : ''}`,
      { role: 'dialog', ariaLabel: kind },
      h('header', {}, h('h2.ol', {}, { shop: 'Shop', bag: 'Backpack', settings: 'Settings' }[kind]), kind !== 'settings' && coins, h('button.btn.red.x', { ariaLabel: 'Close', onclick: () => close() }, '✕')),
      tabs,
      body,
    )
    const shade = h('div.shade', { onclick: (e) => e.target === shade && close() }, win)
    document.body.append(shade)
    open = { kind, tab: first, shade, body, coins, tabs }
    releaseAll()
    if (!swap) audio.play('open')
    ctx.onChange(true)
    timer = setInterval(tickClocks, 1000)
    render()
  }

  function pick(tab) {
    if (open.tab === tab) return
    open.tab = tab
    audio.play('click')
    open.body.scrollTop = 0
    render()
  }

  // Rebuilds the open tab. Cheap: a dozen cards at most, and only when something changed.
  function render() {
    if (!open) return
    const p = ctx.profile()
    open.coins.lastChild.textContent = fmt(p.coins)
    for (const t of open.tabs?.children ?? []) t.classList.toggle('on', t.dataset.tab === open.tab)
    const keep = open.body.scrollTop
    const content = open.kind === 'settings' || open.tab === 'options' ? settings() : open.kind === 'shop' ? shop[open.tab](p) : bag[open.tab](p)
    open.body.replaceChildren(...[content].flat())
    open.body.scrollTop = keep
    tickClocks()
  }
  function tickClocks() {
    const s = net.state
    if (!open || !s) return
    const el = open.body.querySelector('[data-stock]')
    if (el) el.textContent = `Stock: ${s.limitedLeft} / ${CRATES.limited.stock}  ·  ${hms(s.limitedEnds - Date.now() - net.clockOffset)} left`
  }

  const picture = (id) => h('img', { src: ctx.icon(id), alt: '', draggable: false })
  const rarity = (r) => ({ '--r': RARITY[r].color })
  // A button that asks the server, and waits for its answer before it can be pressed again.
  function ask(spec, children, type, message, enough = true) {
    const b = h(spec, {
      onclick() {
        if (!enough) {
          audio.play('error')
          b.classList.remove('no')
          void b.offsetWidth
          b.classList.add('no')
          return ctx.toast('Not enough Coins', 'bad')
        }
        b.disabled = true
        setTimeout(() => (b.disabled = false), 2500)
        audio.play('click')
        net.send(type, message)
      },
    }, children)
    return b
  }
  const price = (n) => [h('span', { html: ICON.coin, style: { display: 'contents' } }), fmt(n)]

  function saleCard(p, kind, id) {
    const it = LISTS[kind][id]
    const have = owns(p, kind, id)
    const slot = kind === 'skin' ? 'skin' : it.slot
    const on = have && p[slot] === id
    const action = have
      ? ask(`button.btn.${on ? 'red' : 'green'}`, on ? 'Take off' : 'Equip', 'equip', { kind, id })
      : it.price
        ? ask('button.btn.gold', price(it.price), 'buy', { kind, id }, p.coins >= it.price)
        : h('button.btn', { disabled: true }, 'In crates')
    return h(
      `div.card${on ? '.on' : ''}`,
      { style: rarity(it.rarity) },
      picture(id),
      h('b.ol', {}, nameOf(kind, id)),
      kind === 'skin' ? h('span.tagline.ol', {}, `+${Math.round(it.boost * 100)}% Coins`) : h('small.ol', {}, it.desc + (kind === 'medic' && p.medic[id] ? ` You have ${p.medic[id]}.` : '')),
      action,
    )
  }
  const grid = (cards) => h('div.grid', {}, cards)

  function crateCard(p, id) {
    const c = CRATES[id]
    const soldOut = id === 'limited' && net.state && net.state.limitedLeft < 1
    return h(
      'div.crate',
      {},
      h('div.left', {}, picture(id), soldOut ? h('button.btn', { disabled: true }, 'Sold out') : ask('button.btn.gold', price(c.price), 'crate', { id }, p.coins >= c.price)),
      h(
        'div',
        {},
        h('h3.ol', {}, c.name),
        id === 'limited' && h('div.stock.ol', { 'data-stock': '' }),
        h('div.drops', {}, c.drops.map((d) => h('div.drop.ol', { style: rarity(LISTS[d.kind][d.id].rarity) }, picture(d.id), h('span', {}, nameOf(d.kind, d.id) + (d.qty > 1 ? ` x${d.qty}` : '')), h('i', {}, `${d.chance}%`)))),
      ),
    )
  }

  const shop = {
    crates: (p) => [crateCard(p, 'wooden'), crateCard(p, 'limited'), h('p.note.ol', {}, 'Already own what you get? You receive Coins instead.'), videoRow(p)],
    equipment: (p) => grid(Object.keys(EQUIPMENT).map((id) => saleCard(p, 'equipment', id))),
    medic: (p) => grid(Object.keys(MEDIC).map((id) => saleCard(p, 'medic', id))),
    skins: (p) => [h('p.note.ol', {}, 'You are this worm when you play as the monster. Its bonus always counts.'), grid(Object.keys(SKINS).map((id) => saleCard(p, 'skin', id)))],
  }
  const empty = (text, tab) => h('div.empty.ol', {}, text, h('br'), h('br'), h('button.btn.green', { onclick: () => show('shop', tab) }, 'Go to the Shop'))
  const bag = {
    equipment: (p) => (p.equipment.length ? grid(p.equipment.map((id) => saleCard(p, 'equipment', id))) : empty('No equipment yet.', 'equipment')),
    skins: (p) => (p.skins.length ? grid(p.skins.map((id) => saleCard(p, 'skin', id))) : empty('No worm skins yet.', 'skins')),
    medic(p) {
      const ids = Object.keys(p.medic).filter((id) => p.medic[id])
      if (!ids.length) return empty('No medic items yet.', 'medic')
      return [h('p.note.ol', {}, 'These are used during a run.'), grid(ids.map((id) => h('div.card', { style: rarity(MEDIC[id].rarity) }, picture(id), h('b.ol', {}, MEDIC[id].name), h('small.ol', {}, MEDIC[id].desc), h('span.tagline.ol', {}, `x${p.medic[id]}`))))]
    },
  }

  // Items that cost videos, only where Boxity serves ads. Boxity decides which are on and their cost.
  function videoRow(p) {
    const holder = h('div')
    if (!bloxity.adsAvailable()) return holder
    void bloxity.videoItems().then((items) => {
      for (const item of items) {
        const own = VIDEO_ITEMS.find((v) => v.id === item.id)
        if (!own || (own.kind === 'permanent' && own.give.every((g) => owns(p, g.kind, g.id)))) continue
        const b = h('button.btn.green', {
          async onclick() {
            b.disabled = true
            close(true)
            const r = await bloxity.watchItem(item.id)
            if (r.token) net.send('videoItem', { id: item.id, token: r.token })
            else ctx.toast('No video right now. Try again later.')
          },
        }, `Watch ${p.videos[item.id] ?? 0}/${item.videos}`)
        holder.append(h('div.crate', {}, h('div.left', {}, picture(own.give[0].id), b), h('div', {}, h('h3.ol', {}, item.name), h('p.ol', {}, item.description))))
      }
    })
    return holder
  }

  function settings() {
    const slider = (label, value, min, max, step, change) => {
      const input = h('input', { type: 'range', min, max, step, ariaLabel: label })
      input.value = value
      const fill = () => input.style.setProperty('--v', `${((input.value - min) / (max - min)) * 100}%`)
      input.oninput = () => {
        fill()
        change(Number(input.value))
      }
      fill()
      return h('label.set.ol', {}, label, input)
    }
    const choice = (label, options, value, change) => {
      const seg = h('div.seg')
      for (const o of options) {
        const b = h('button.tab', {
          onclick() {
            for (const c of seg.children) c.classList.toggle('on', c === b)
            audio.play('click')
            change(o)
          },
        }, o)
        b.classList.toggle('on', o === value)
        seg.append(b)
      }
      return h('div.set.ol', {}, label, seg)
    }
    const s = bloxity.settings
    const inside = bloxity.embedded()
    return [
      // Boxity's own menu has these inside the portal.
      !inside && slider('Music', s.music_volume, 0, 100, 5, (v) => bloxity.changeSetting('music_volume', v)),
      slider('Sound effects', prefs.sfx, 0, 100, 5, (v) => setPref('sfx', v)),
      !inside && slider('Camera speed', s.camera_sensitivity, 0.2, 3, 0.1, (v) => bloxity.changeSetting('camera_sensitivity', v)),
      !inside && choice('Graphics', ['Low', 'Medium', 'High'], s.graphics_quality === 'Ultra' ? 'High' : s.graphics_quality, (v) => bloxity.changeSetting('graphics_quality', v)),
      choice('Auto quality', ['On', 'Off'], prefs.autoQuality ? 'On' : 'Off', (v) => setPref('autoQuality', v === 'On')),
      choice('Reduced motion', ['On', 'Off'], prefs.calm ? 'On' : 'Off', (v) => setPref('calm', v === 'On')),
      choice('Sound captions', ['On', 'Off'], prefs.captions ? 'On' : 'Off', (v) => setPref('captions', v === 'On')),
      !inside && choice('Show FPS', ['On', 'Off'], s.show_fps ? 'On' : 'Off', (v) => bloxity.changeSetting('show_fps', v === 'On')),
      bloxity.canLogin() && h('button.btn.blue', { style: { width: '100%', 'margin-top': '8px' }, onclick: () => bloxity.showLogin() }, 'Log in with Boxity'),
    ].filter(Boolean)
  }

  // The reveal: the box shakes, then the prize pops out. Tap to skip or close.
  function prize(boxId, got, done) {
    const it = got.kind === 'coins' ? null : LISTS[got.kind][got.id]
    const r = it ? RARITY[it.rarity] : { color: '#ffc72b', label: 'Coins' }
    const inner = h('div.prize-in', {}, h('img.box', { src: ctx.icon(boxId), alt: '' }))
    const el = h('div.prize', { style: { '--r': r.color } }, inner)
    document.body.append(el)
    audio.play('crate')
    let stage = 0
    let t = setTimeout(reveal, prefs.calm ? 150 : 850)
    function reveal() {
      stage = 1
      clearTimeout(t)
      audio.play('reveal')
      const title = got.kind === 'coins' ? `+${fmt(got.qty)} Coins` : nameOf(got.kind, got.id) + (got.qty > 1 ? ` x${got.qty}` : '')
      const line = got.dupe !== undefined ? `Already yours: +${fmt(got.dupe)} Coins` : r.label
      inner.replaceChildren(h('img.item', { src: ctx.icon(got.kind === 'coins' ? 'coin' : got.id), alt: '' }), h('h2.ol', {}, title), h('p.ol', {}, line))
      done?.()
      t = setTimeout(end, 2600)
    }
    function end() {
      clearTimeout(t)
      el.remove()
    }
    el.onclick = () => (stage ? end() : reveal())
  }

  return { show, close, render, prize, isOpen: () => !!open, kind: () => open?.kind }
}
