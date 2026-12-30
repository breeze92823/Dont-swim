// Everyone else in the hub: their Actors, moved smoothly between the positions the server sends.
import { CanvasTexture, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry } from 'three'
import { Actor } from '../avatar/actor.js'
import * as bloxity from '../bloxity.js'
import { audio } from '../audio/audio.js'
import { NET } from '../config.js'
import { net } from '../net/net.js'
import { label, text } from './labels.js'

export function hash(s) {
  let h = 7
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0
  return h
}

const KEEP = 14
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t

class Remote {
  constructor(parent, id, p, clipFor) {
    this.id = id
    this.actor = new Actor(parent, { seed: hash(id) })
    this.snaps = [] // { t, x, y, z, yaw, speed, air }, oldest first; the objects are reused
    this.input = { grounded: true, speed: 0, verticalVelocity: 0, turn: 0 }
    this.clipFor = clipFor
    this.stride = 0
    this.look = null
    this.emoteAt = p.emoteAt
    this.push(p, performance.now())
    this.actor.group.position.set(p.x, p.y, p.z)
    this.actor.group.rotation.y = p.yaw
    this.sync(p)
  }

  push(p, now) {
    const s = this.snaps
    const lastOne = s[s.length - 1]
    if (lastOne && lastOne.x === p.x && lastOne.y === p.y && lastOne.z === p.z && lastOne.yaw === p.yaw && lastOne.speed === p.speed) return
    // Nothing is sent while standing still, so say where they stood until just now.
    if (lastOne && now - lastOne.t > NET.sendMs * 2.5) this.add(lastOne, now - NET.sendMs * 1.25)
    this.add(p, now)
  }
  add(p, t) {
    const s = this.snaps
    const o = s.length >= KEEP ? s.shift() : {}
    o.t = t
    o.x = p.x
    o.y = p.y
    o.z = p.z
    o.yaw = p.yaw
    o.speed = p.speed
    o.air = p.air
    s.push(o)
  }

  sync(p) {
    this.name = p.name
    this.uid = p.uid
    this.actor.setTag(p.name, p.wins)
    this.actor.setItems(p.hand, p.wear, p.skin)
    this.actor.setHidden(p.away)
    const look = `${p.outfitKey}|${p.equipped}`
    if (look !== this.look) {
      this.look = look
      let equipped = null
      try {
        equipped = p.equipped ? JSON.parse(p.equipped) : null
      } catch {
        // Drawn as a plain guest.
      }
      void this.actor.dress({ outfitKey: p.outfitKey, equipped, proportions: equipped?.proportions, skinUrl: equipped ? bloxity.skinUrlFor(equipped) : null })
      void bloxity.walkClip(equipped?.walkId).then((clip) => this.actor.setWalk(clip))
    }
    if (p.emoteAt !== this.emoteAt) {
      this.emoteAt = p.emoteAt
      if (!p.emote) this.actor.playEmote(null)
      else void this.clipFor(p.emote).then((clip) => clip && this.actor.playEmote(clip, Math.max(0, (Date.now() + net.clockOffset - p.emoteAt) / 1000)))
    }
  }

  update(dt, now, camera, far, fx) {
    const g = this.actor.group
    const s = this.snaps
    const t = now - NET.delayMs
    let i = s.length - 1
    while (i > 0 && s[i - 1].t > t) i--
    const b = s[i]
    const a = i > 0 ? s[i - 1] : b
    const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1
    const jump = Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 6 // a teleport: don't slide across the hall
    g.position.set(jump ? b.x : a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, jump ? b.z : a.z + (b.z - a.z) * k)
    g.rotation.y = lerpAngle(a.yaw, b.yaw, k)
    const settled = i === s.length - 1 && now - b.t > 600 // no news: standing still
    this.input.speed = settled && b.air === 0 ? Math.min(b.speed, 0.01) : a.speed + (b.speed - a.speed) * k
    this.input.grounded = b.air === 0
    this.input.verticalVelocity = b.air * 6
    if (!g.visible) return
    const d = Math.hypot(g.position.x - camera.position.x, g.position.z - camera.position.z)
    if (this.actor.tag) this.actor.tag.visible = d < 30
    this.actor.update(dt, this.input, d > 30 ? 3 * far : d > 17 ? 2 * far : 1)
    if (this.input.grounded && this.input.speed > 1 && d < 16) {
      this.stride += this.input.speed * dt
      if (this.stride > 2.3) {
        this.stride = 0
        audio.play('step', { at: g.position, reach: 14, gain: 0.45, rate: 0.9 + Math.random() * 0.2 })
        fx.puff(g.position.x, 0, g.position.z)
      }
    }
  }
}

export function createPeople(scene, clipFor) {
  const remotes = new Map()
  let known = false // the first full list has been seen: later arrivals are news

  // Round soft shadows under every character, in one draw call.
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 })
  const ctx = c.getContext('2d')
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 32)
  grad.addColorStop(0, 'rgba(0,0,0,0.55)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  const shadows = new InstancedMesh(new PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }), 24)
  shadows.frustumCulled = false
  shadows.renderOrder = 1
  scene.add(shadows)
  const o = new Object3D()

  const bubbles = new Map() // actor -> { sprite, until }
  function say(actor, message, seconds) {
    bubbles.get(actor)?.end()
    const b = label([4.6, 1.5], 84, (g, w, h, lines) => {
      g.fillStyle = 'rgba(255,255,255,0.95)'
      g.strokeStyle = '#14161f'
      g.lineWidth = 5
      g.beginPath()
      g.roundRect(4, 4, w - 8, h - 24, 22)
      g.fill()
      g.stroke()
      g.beginPath()
      g.moveTo(w / 2 - 12, h - 22)
      g.lineTo(w / 2, h - 5)
      g.lineTo(w / 2 + 12, h - 22)
      g.fill()
      lines.forEach((l, i) => text(g, l, w / 2, (h - 20) / 2 + (i - (lines.length - 1) / 2) * 34 + 3, 30, '#14161f', { outline: '', max: w - 30, weight: 700 }))
    }, { billboard: true })
    b.center.set(0.5, 0)
    b.position.y = 3
    b.set(String(message).split('\n').slice(0, 2))
    actor.group.add(b)
    const end = () => {
      clearTimeout(timer)
      b.removeFromParent()
      b.material.map.dispose()
      b.material.dispose()
      bubbles.delete(actor)
    }
    const timer = setTimeout(end, seconds * 1000)
    bubbles.set(actor, { end })
  }

  return {
    remotes,
    say,
    byUid: (uid) => [...remotes.values()].find((r) => r.uid && r.uid === uid),
    sync(state, me) {
      const now = performance.now()
      for (const [id, p] of state.players) {
        if (id === me) continue
        const r = remotes.get(id)
        if (r) {
          r.push(p, now)
          r.sync(p)
          continue
        }
        remotes.set(id, new Remote(scene, id, p, clipFor))
        if (known) bloxity.playerJoined(p.name)
        else bloxity.playerInRoom(p.name)
      }
      known = true
      for (const [id, r] of remotes) {
        if (state.players.has(id)) continue
        bubbles.get(r.actor)?.end()
        r.actor.dispose()
        remotes.delete(id)
      }
    },
    clear() {
      for (const r of remotes.values()) r.actor.dispose()
      remotes.clear()
      known = false
    },
    update(dt, camera, far, fx, others) {
      const now = performance.now()
      let n = 0
      const shadow = (p) => {
        if (n >= 24) return
        o.position.set(p.x, 0.035, p.z)
        o.scale.setScalar(Math.max(0.35, 1 - p.y * 0.22))
        o.updateMatrix()
        shadows.setMatrixAt(n++, o.matrix)
      }
      for (const a of others) if (a.group.visible) shadow(a.group.position)
      for (const r of remotes.values()) {
        r.update(dt, now, camera, far, fx)
        if (r.actor.group.visible) shadow(r.actor.group.position)
      }
      shadows.count = n
      shadows.instanceMatrix.needsUpdate = true
    },
  }
}
