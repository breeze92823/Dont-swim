// Windows that are not shops: the quest drums, the journal, and what waited while you were away.
import { FINDS, QUESTS, QUEST_PAY, dayOf, pumpHours, pumpRate, streakPay, todays } from '../../shared/game/daily.js'
import { STAGES } from '../../shared/game/stages/index.js'
import { incomeAt, starsOf } from '../../shared/game/campaign.js'
import { fmt, h, hms } from '../../ui/dom.js'
import { STAR } from './icons.js'

export const STAR_NAME = { safe: 'The long way', normal: 'The middle way', risky: 'The risky way', hidden: 'The hidden way', clean: 'Never caught', swift: 'Fast', dark: 'In the dark' }
const time = (ms) => `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(1).padStart(4, '0')}`

export function createPages({ now, send, play }) {
  let rolling = 0
  let away = null
  const roll = () => {
    rolling = performance.now()
    play('lever')
    send('lever', {})
  }
  const quests = {
    title: 'Daily Quests',
    render(p, api) {
      const g = p.game
      const d = todays(g, now())
      const left = (dayOf(now()) + 1) * 86400000 - now()
      const each = Math.round(incomeAt(g.highest) * QUEST_PAY.each)
      const grand = Math.round(incomeAt(g.highest) * QUEST_PAY.grand)
      const fresh = performance.now() - rolling < 1600
      const row = (q, i) => {
        const text = q ? QUESTS[q.id].text(q.goal, { ...g, highest: q.stage || g.highest }) : '?   ?   ?'
        const face = h('div.g-face', {}, h('span', {}, text), q && (q.paid ? h('em', {}, 'Done') : h('em', {}, `${Math.floor(q.n)} / ${q.goal}`)))
        const drum = h(`div.g-drum${q?.paid ? '.done' : ''}${fresh && q ? '.roll' : ''}`, { style: { '--d': `${i * 0.22}s` } }, face)
        if (q && !q.paid) face.append(h('i', { style: { width: `${(q.n / q.goal) * 100}%` } }))
        return h('div.g-quest', {}, drum, h('b.ol', {}, ...api.price(each)))
      }
      return [
        h(`div.g-quest.grand`, {}, h(`div.g-drum${d?.grand ? '.done' : ''}`, {}, h('div.g-face', {}, h('span', {}, d?.grand ? 'Grand Prize won today' : 'Grand Prize: finish all three'), h('em', {}, d?.grand ? 'Done' : 'and a surprise'))), h('b.ol', {}, ...api.price(grand))),
        ...[0, 1, 2].map((i) => row(d?.list[i], i)),
        d ? h('p.note.ol', {}, `New quests in ${hms(left)}`) : h('button.btn.green.g-lever', { onclick: (e) => ((e.currentTarget.disabled = true), roll()) }, 'Pull the lever'),
      ]
    },
  }
  const back = {
    get title() {
      return away?.pump ? 'Welcome back' : 'Your daily gift'
    },
    render(p, api) {
      if (!away) return []
      const parts = []
      if (away.pump) parts.push(h('div.g-away', {}, api.picture('pump'), h('div', {}, h('b.ol', {}, 'The Drain Pump kept working'), h('p.ol', {}, `${hms(Math.min(away.away, pumpHours(p.game) * 3600e3))} at ${pumpRate(p.game).toFixed(0)} Coins a minute`)), h('strong.ol', {}, `+${fmt(away.pump)}`)))
      if (away.day) {
        parts.push(h('div.g-away', {}, api.picture('coins'), h('div', {}, h('b.ol', {}, `Day ${away.day} in a row`), h('p.ol', {}, away.extra ? 'A week! Here is a Lifebuoy as well.' : 'Miss a day and you only go back one step.')), h('strong.ol', {}, `+${fmt(away.gift)}`)))
        parts.push(h('div.g-days', {}, Array.from({ length: 7 }, (_, i) => {
          const day = away.day - ((away.day - 1) % 7) + i
          return h(`span${day <= away.day ? '.on' : ''}.ol`, {}, h('small', {}, `Day ${day}`), fmt(Math.round(incomeAt(p.game.highest) * streakPay(day))))
        })))
      }
      parts.push(h('button.btn.green.g-lever', { onclick: () => api.close() }, 'Thank you'))
      return parts
    },
  }
  // Stars, best times and the things that were found.
  function journal(p) {
    const g = p.game
    const rows = STAGES.map((s) => {
      const open = s.id <= g.highest
      const have = g.stars[s.id] ?? []
      const found = g.found.includes(s.id)
      return h(`div.g-page${open ? '' : '.shut'}`, {},
        h('b.ol', {}, `${s.id}. ${open ? s.name : '? ? ?'}`),
        open && h('span.g-stars.small', {}, starsOf(s.id).map((x) => h(`i${have.includes(x) ? '.has' : ''}`, { html: STAR, title: STAR_NAME[x] }))),
        open && h('small.ol', {}, g.best[s.id] ? `Best ${time(g.best[s.id])}` : 'Not finished yet'),
        found ? h('details', {}, h('summary.ol', {}, FINDS[s.id - 1][0]), h('p.ol', {}, FINDS[s.id - 1][1])) : open && h('small.ol.dim', {}, 'Something is still hidden here'))
    })
    const total = STAGES.reduce((n, s) => n + starsOf(s.id).length, 0)
    const got = Object.values(g.stars).reduce((n, l) => n + l.length, 0)
    return [
      h('p.note.ol', {}, `${got} of ${total} stars, ${g.found.length} of ${STAGES.length} things found${g.endless.ever ? `, ${g.endless.ever} Endless halls in a row` : ''}`),
      h('p.note.ol.dim', {}, `Stars, in order: ${starsOf(5).map((x) => STAR_NAME[x].toLowerCase()).join(', ')}.`),
      ...rows,
    ]
  }
  return {
    pages: { quests, away: back },
    journal,
    roll,
    setAway: (a) => (away = a),
  }
}

// The nearest thing worth doing, in a few words: something small, or the gate.
export function nearestGoal(p, now, gateLeft) {
  const g = p.game
  const d = todays(g, now)
  if (!d) return 'New quests: pull the lever'
  const open = d.list.filter((q) => !q.paid).sort((a, b) => b.n / b.goal - a.n / a.goal)[0]
  const gate = gateLeft(g, g.highest)
  if (g.cleared >= g.highest && gate && p.coins / gate > 0.5) return `${fmt(Math.max(0, gate - p.coins))} more Coins for the next gate`
  if (open) return `${QUESTS[open.id].text(open.goal, { ...g, highest: open.stage || g.highest })}${open.goal > 1 ? ` (${Math.floor(open.n)}/${open.goal})` : ''}`
  // The first stage with a star left: every run begins at Stage 1.
  const at = Array.from({ length: g.highest }, (_, i) => i + 1).find((n) => starsOf(n).some((s) => !(g.stars[n] ?? []).includes(s)))
  const missing = at && starsOf(at).find((s) => !(g.stars[at] ?? []).includes(s))
  if (missing) return `Stage ${at} star: ${STAR_NAME[missing].toLowerCase()}`
  return gate ? `${fmt(gate)} Coins open the next gate` : ''
}
