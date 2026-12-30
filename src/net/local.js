// The hub without a server: the same rules (src/shared) run in this browser, for one player. Used
// only in development when no server answers; a real build never pays out Coins by itself.
import { BOARD_LOCAL } from './wire.js'
import { DOORS, SPAWN } from '../shared/layout.js'
import { CRATES } from '../shared/economy.js'
import * as rules from '../shared/rules.js'
import { matchFor, Parties } from '../shared/parties.js'

const KEY = 'dont-swim-offline'

export function localHub(emit, name) {
  const id = 'local'
  let profile = rules.newProfile()
  try {
    profile = rules.sanitizeProfile(JSON.parse(localStorage.getItem(KEY)))
  } catch {
    // Fresh start.
  }
  const me = { id, name, uid: '', wins: 0, x: SPAWN.x, y: 0, z: SPAWN.z, yaw: SPAWN.yaw, speed: 0, air: 0, door: -1, away: false, hand: '', wear: '', skin: '', outfitKey: '', equipped: '', emote: '', emoteAt: 0 }
  const state = { players: new Map([[id, me]]), doors: DOORS.map(() => ({ status: 'idle', seconds: 0, members: '' })), limitedLeft: CRATES.limited.stock - 77, limitedEnds: rules.limitedSeason().endsAt, knobs: '' }
  let match = null

  const publish = () => {
    Object.assign(me, { wins: profile.wins, hand: profile.hand, wear: profile.wear, skin: profile.skin })
    try {
      localStorage.setItem(KEY, JSON.stringify(profile))
    } catch {
      // Private browsing.
    }
    emit('profile', { ...profile, now: Date.now(), saved: true })
    emit('boards', BOARD_LOCAL(name, profile))
    emit('state')
  }
  const act = (action, change) => {
    const next = structuredClone(profile)
    const r = change(next)
    if (r.ok) profile = next
    emit('result', { action, ...r })
    publish()
    return r
  }
  const begin = (m) => {
    match = m
    emit('startMatch', m)
  }
  const parties = new Parties({
    onChange(d) {
      state.doors[d.index] = { status: d.status, seconds: d.seconds, members: d.members.join(',') }
      me.door = d.members.includes(id) ? d.index : -1
      emit('state')
    },
    onStart: (d) => begin(matchFor(d, [{ id, name, leader: true }])),
  })
  const timer = setInterval(() => parties.tick(0.1), 100)

  const on = {
    move: () => {},
    look: () => {},
    identify: () => {},
    emote(m) {
      me.emote = m.id
      me.emoteAt = Date.now()
      emit('state')
    },
    joinDoor(m) {
      const door = DOORS.find((d) => d.id === m.door)
      const error = parties.join(id, m.door, rules.isUnlocked(profile, door))
      if (error) emit('result', { action: 'joinDoor', ok: false, error, door: m.door })
      else if (!profile.guided) act('guided', (p) => ((p.guided = true), { ok: true }))
    },
    leaveParty: () => parties.leave(id),
    startNow: () => parties.startNow(id),
    buy: (m) => act('buy', (p) => rules.buy(p, m.kind, m.id)),
    equip: (m) => act('equip', (p) => rules.equip(p, m.kind, m.id)),
    crate(m) {
      if (act('crate', (p) => rules.openCrate(p, m.id)).ok && m.id === 'limited') state.limitedLeft--
    },
    gift: () => act('gift', (p) => rules.claimGift(p)),
    adGift: () => emit('result', { action: 'adGift', ok: false, error: 'ad' }),
    videoItem: () => emit('result', { action: 'videoItem', ok: false, error: 'ad' }),
    monster() {
      if (!act('monster', (p) => rules.payMonster(p)).ok) return
      const door = DOORS[Math.floor(Math.random() * DOORS.length)]
      begin({ ...matchFor({ ...door, partyId: `monster-${Date.now()}` }, [{ id, name, leader: true }]), mode: 'monster' })
    },
    returnToHub(m) {
      if (match) act('match', (p) => rules.finishMatch(p, match, m))
      match = null
    },
  }
  setTimeout(publish, 0)
  return { state, sessionId: id, roomId: '', send: (type, msg) => on[type]?.(msg ?? {}), leave: () => clearInterval(timer) }
}
