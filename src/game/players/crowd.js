// The other players in this hall: their Bloxity look, moved smoothly between what the server sends,
// riding the floors they stand on, with their strokes, emotes, items and flares.
import { Actor } from '../../avatar/actor.js'
import * as bloxity from '../../bloxity.js'
import { lightAt } from '../../hub/light.js'
import { offsetAt } from '../../shared/game/motion.js'
import { F } from '../../shared/game/core.js'
import { inAir } from '../world/air.js'
import { createStrokes } from './strokes.js'

export function hash(s) {
  let h = 7
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0
  return h
}
// Characters carry the same even light everywhere; the hall's own light, fog and flares come from
// inAir(), like for everything else.
const even = [0, 0, 0]
lightAt(-4, 1, 4, 0, 0, 0, even)
export const gameLight = (x, y, z, a, b, c, out) => {
  out[0] = even[0]
  out[1] = even[1]
  out[2] = even[2]
}
export function airy(actor) {
  actor.onDressed = (a) => {
    for (const m of [...a.materials, a.itemMaterial]) {
      inAir(m, { shade: 0.5 })
      m.needsUpdate = true
    }
  }
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const here = { x: 0, y: 0, z: 0 }
const then = { x: 0, y: 0, z: 0 }

class Mate {
  constructor(parent, id) {
    this.id = id
    this.actor = new Actor(parent, { seed: hash(id), light: gameLight })
    airy(this.actor)
    this.strokes = createStrokes(this.actor)
    this.pose = { grounded: true, speed: 0, verticalVelocity: 0, turn: 0 }
    this.body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, mode: 'ground', under: false, sprinting: false, climb: null }
    this.facing = 0
    this.flags = 0
    this.flare = 0
    this.hearts = 3
    this.seen = false
    this.look = null
    this.name = ''
    this.uid = ''
    this.party = ''
    this.emoteAt = 0
    this.stride = 0
    this.on = null
  }
  // p: what the room knows about them (schema)
  sync(p, clock) {
    this.name = p.name
    this.uid = p.uid
    this.party = p.party
    this.away = p.away
    this.actor.setItems(p.hand, p.wear, p.skin)
    const look = `${p.outfitKey}|${p.equipped}`
    if (look !== this.look) {
      this.look = look
      let equipped = null
      try {
        equipped = p.equipped ? JSON.parse(p.equipped) : null
      } catch {
        // Drawn as a plain guest.
      }
      this.actor.dress({ outfitKey: p.outfitKey, equipped, proportions: equipped?.proportions, skinUrl: equipped ? bloxity.skinUrlFor(equipped) : null }).catch((err) => console.warn('[game] avatar', err))
      void bloxity.walkClip(equipped?.walkId).then((clip) => this.actor.setWalk(clip))
    }
    if (p.emoteAt !== this.emoteAt) {
      this.emoteAt = p.emoteAt
      if (!p.emote) this.actor.playEmote(null)
      else void bloxity.emoteClip(p.emote).then((clip) => clip && this.actor.playEmote(clip, Math.max(0, clock() - p.emoteAt / 1000)))
    }
  }
}

export function createCrowd(parent) {
  const mates = new Map()
  const flares = []
  const free = [] // reused flare objects
  return {
    mates,
    flares,
    get: (id) => mates.get(id),
    byUid: (uid) => [...mates.values()].find((m) => m.uid && m.uid === uid),
    // players: the room's list, or null when playing alone
    sync(players, me, clock) {
      if (!players) return
      for (const [id, p] of players) {
        if (id === me || p.monster) continue
        let m = mates.get(id)
        if (!m) mates.set(id, (m = new Mate(parent, id)))
        m.sync(p, clock)
      }
      for (const [id, m] of mates) {
        if (players.has(id)) continue
        m.actor.dispose()
        mates.delete(id)
      }
    },
    // a, b: the moments around the one that is drawn; k: how far between them; t: its time
    update(dt, a, b, k, t, time, course, solids, eye, me, on) {
      for (const m of mates.values()) m.seen = false
      free.push(...flares.splice(0))
      if (a && b) {
        for (const r of b.p) {
          const m = r[0] === me ? null : mates.get(r[0])
          if (!m) continue
          const q = a.p.find((x) => x[0] === r[0]) ?? r
          const o = m.body
          const jump = Math.hypot(q[1] - r[1], q[3] - r[3]) > 5
          const e = jump ? 1 : k
          o.x = q[1] + (r[1] - q[1]) * e
          o.y = q[2] + (r[2] - q[2]) * e
          o.z = q[3] + (r[3] - q[3]) * e
          o.vx = r[4]
          o.vz = r[5]
          m.facing = q[6] + wrap(r[6] - q[6]) * e
          m.flags = r[7]
          m.flare = r[8]
          m.hearts = r[9]
          m.on = null
          const floor = r[10] >= 0 && r[10] === q[10] ? course.platforms[r[10]] : null
          if (floor) {
            m.on = solids.byId[floor.id] ?? null
            if (floor.move) {
              offsetAt(floor.move, time, here)
              offsetAt(floor.move, t, then)
              o.x += here.x - then.x
              o.y += here.y - then.y
              o.z += here.z - then.z
              o.vx -= (here.x - then.x) / Math.max(0.01, time - t)
              o.vz -= (here.z - then.z) / Math.max(0.01, time - t)
            }
          }
          const mode = m.flags & F.climb ? 'climb' : m.flags & F.swim ? 'swim' : m.flags & F.ground ? 'ground' : 'air'
          if (mode === 'swim' && o.mode !== 'swim' && m.met) on.splash(m)
          o.mode = mode
          o.under = !!(m.flags & F.under)
          o.sprinting = !!(m.flags & F.sprint)
          m.seen = !(m.flags & F.dead)
          m.met = true
        }
      }
      for (const m of mates.values()) {
        const { actor, body, strokes, pose } = m
        if (!m.seen) m.met = false
        const d = Math.hypot(body.x - eye.x, body.z - eye.z)
        // Not from the inside of somebody's head.
        actor.setHidden(!m.seen || (d < 0.75 && Math.abs(eye.y - body.y - 1.2) < 1.3))
        if (!m.seen) continue
        const speed = Math.hypot(body.vx, body.vz)
        actor.group.position.set(body.x, body.y + Math.sin(Math.min(1.4, strokes.lean)) * 0.75, body.z)
        actor.group.rotation.set(strokes.lean, m.facing, 0, 'YXZ')
        pose.grounded = body.mode !== 'air'
        pose.speed = body.mode === 'ground' ? speed : 0
        pose.verticalVelocity = body.mode === 'air' ? 3 : 0
        actor.update(dt, pose, d > 45 ? 3 : d > 22 ? 2 : 1)
        if (d < 45) strokes.update(dt, body, 0, time)
        for (const w of actor.worn) w.visible = d < 28 // far away, nobody sees a hat
        m.stride += (body.mode === 'ground' ? speed : speed * 1.2) * dt
        if (m.stride > 2.3) {
          m.stride = 0
          if (d < 30) on.step(m, d)
        }
        if (m.flare > 0) {
          const f = free.pop() ?? {}
          f.x = body.x + Math.cos(m.facing) * 0.5
          f.y = body.y + 1.2
          f.z = body.z - Math.sin(m.facing) * 0.5
          f.left = m.flare
          flares.push(f)
        }
      }
    },
    dispose() {
      for (const m of mates.values()) m.actor.dispose()
      mates.clear()
    },
  }
}
