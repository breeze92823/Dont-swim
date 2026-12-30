// The game's line to whoever decides: a game room on the server, or, with nobody to ask, the same
// rules running right here. Either way messages are collected and read once a frame.
import { GameCore, THINK, solo } from '../shared/game/core.js'

const MAX_SNAPS = 60
class Inbox {
  constructor() {
    this.list = []
  }
  put(type, m) {
    // A tab in the background reads nothing: old positions are worth nothing either.
    if (type === 'snap' && this.list.length > MAX_SNAPS) {
      const i = this.list.findIndex((x) => x[0] === 'snap')
      if (i >= 0) this.list.splice(i, 1)
    }
    this.list.push([type, m])
  }
  read() {
    const l = this.list
    this.list = []
    return l
  }
}

// lag: ms each way, to try out what a slow line feels like.
export function soloLink({ level = 'easy', lightsOut = false, variant, withWorm = true, profile, stage, name = 'You', lag = 0, beast = false, clock = () => Date.now() / 1000 }) {
  const inbox = new Inbox()
  const id = 'me'
  const late = (fn) => (lag ? setTimeout(fn, lag) : fn())
  const core = new GameCore({ level, lightsOut, variant, withWorm, bank: solo(profile), send: (to, type, m) => to === id && late(() => inbox.put(type, m)) })
  // beast (test page): be the worm, with somebody made of code to chase.
  if (beast) {
    core.join('bot', { name: 'Bot', stage })
    core.joinMonster(id, { name })
  } else core.join(id, { name, stage })
  let owed = 0
  return {
    id,
    solo: true,
    monster: beast,
    level,
    lightsOut,
    variant: core.variant,
    week: core.week,
    core,
    clock,
    delay: 0.06 + lag / 1000,
    status: 'online',
    players: null,
    knobs: '',
    read: () => inbox.read(),
    send: (type, m) => late(() => core.receive(id, type, m)),
    update(dt) {
      owed = Math.min(owed + dt, 0.25)
      for (; owed >= THINK; owed -= THINK) core.step(THINK, clock())
    },
    leave: async () => {},
  }
}

// open: net.openGame. Resolves once the game has said welcome.
export function gameLink(open) {
  const inbox = new Inbox()
  const players = new Map()
  let offset = 0 // server clock - ours, ms
  let best = Infinity
  let pingIn = 0
  let gap = 0
  let lastSnap = 0
  let bye = null
  let welcomed = null
  let givingUp = 0
  const lost = () => {
    if (link.status === 'gone') return
    link.status = 'gone'
    clearTimeout(givingUp)
    line.close()
    inbox.put('lost', {})
  }
  const hear = {
    welcome(m) {
      link.id = m.id
      link.level = m.level
      link.lightsOut = m.lightsOut
      link.variant = m.variant
      link.week = m.week
      link.monster = m.monster
      if (best === Infinity) offset = m.now - Date.now()
      welcomed?.(link)
    },
    pong(m) {
      const rtt = performance.now() - m.a
      link.rtt = rtt
      if (rtt > best) return
      best = rtt
      offset = m.now + rtt / 2 - Date.now()
    },
    players(m) {
      for (const id in m.set) players.set(id, m.set[id])
      for (const id of m.gone) players.delete(id)
      link.knobs = m.knobs
    },
    snap(m) {
      // How uneven the line is decides how far behind the others are drawn.
      const now = performance.now()
      if (lastSnap) {
        const g = Math.min(400, now - lastSnap)
        gap += (g - gap) * (g > gap ? 0.2 : 0.02)
      }
      lastSnap = now
      link.delay += (Math.min(0.32, 0.04 + Math.max(0.06, gap / 1000) + Math.min(0.15, link.rtt / 2000)) - link.delay) * 0.05
      inbox.put('snap', m)
    },
    bye: () => bye?.(),
  }
  const line = open((event, type, m) => {
    if (event === 'message') return hear[type] ? hear[type](m) : inbox.put(type, m)
    if (event === 'gone') return lost()
    // ('drop' comes again for every attempt that fails: the clock starts with the first.)
    if (link.status === 'gone' || (event === 'drop' && link.status === 'reconnecting')) return
    clearTimeout(givingUp)
    link.status = event === 'back' ? 'online' : 'reconnecting'
    // The place is kept for 20 s; after that there is nothing to come back to.
    if (event === 'drop') givingUp = setTimeout(lost, 22000)
  })
  const link = {
    id: line.id,
    solo: false,
    status: 'online',
    delay: 0.12,
    rtt: 0,
    knobs: '',
    players,
    clock: () => (Date.now() + offset) / 1000,
    read: () => inbox.read(),
    send(type, m) {
      if (link.status === 'online') line.send(type, m)
    },
    update(dt) {
      if ((pingIn -= dt) > 0) return
      pingIn = best === Infinity || link.rtt === 0 ? 0.25 : 3
      best *= 1.15 // an old good answer slowly stops counting
      link.send('ping', { a: performance.now() })
    },
    // Says goodbye and waits (a moment) until everything earned has been paid.
    async leave() {
      if (link.status === 'gone') return
      const said = new Promise((r) => (bye = r))
      link.send('quit', {})
      await Promise.race([said, new Promise((r) => setTimeout(r, 2500))])
      link.status = 'gone'
      clearTimeout(givingUp)
      line.close()
    },
  }
  return new Promise((done, fail) => {
    welcomed = done
    setTimeout(() => {
      if (welcomed !== done || link.level) return
      line.close()
      fail(new Error('no welcome'))
    }, 8000)
    line.send('ready', {})
  })
}
