// What this hall's worms look, sound and feel like from here. What they do is decided elsewhere:
// this draws the moments it is told about and reacts to what happens.
import { createWormView } from './view.js'

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const NAMES = ['x', 'y', 'z', 'yaw', 'mouth', 'tilt', 'state', 'target', 'lunging', 'speed']
const none = { x: 0, y: -9, z: -999, yaw: 0, mouth: 0, tilt: 0, state: 'lurk', target: '', lunging: 0, speed: 0 }

// What is heard, for those who can't: shown when captions are on.
const HEARD = { rise: 'Water rises', roused: 'It is awake', warn: 'Growling', lunge: 'It strikes', miss: 'Teeth snap', snap: 'Teeth snap', sink: 'It sinks away', notice: 'It has heard you', fright: 'It flinches', shadow: 'Bubbles', tremble: 'The pipe trembles', leap: 'It leaps', ram: 'A blow from below' }

// caption(text, x, z)
export function createFoes(scene, { ripples, fx, sound, view, caption }) {
  const foes = []
  const eyes = { x: 0, y: 0, z: 0 }
  const mood = { fear: 0, chase: 0, panic: 0, dread: 0 }
  let glance = 0
  let glanceAt = null
  let count = 0
  let skin
  const read = (row, into) => {
    for (let i = 0; i < NAMES.length; i++) into[NAMES[i]] = row[i]
    return into
  }
  return {
    foes,
    mood,
    hunts: (id) => foes.some((f, i) => i < count && (f.last.state === 'hunt' || f.last.state === 'strike') && f.last.target === id),
    first: () => (count ? foes[0].last : null),
    // The skin of the player who is the worm; nothing = its own.
    wear(color) {
      skin = color
      foes[0]?.view.tint(color)
    },
    // The nearest worm, as drawn.
    near(x, z) {
      let best = null
      let bestD = Infinity
      for (let i = 0; i < count; i++) {
        const n = foes[i].view.now
        const d = Math.hypot(n.x - x, n.z - z)
        if (d < bestD) {
          bestD = d
          best = foes[i]
        }
      }
      return best
    },
    prepare(n) {
      while (foes.length < n) {
        const size = foes.length ? 0.7 : 1
        const view = createWormView(scene, size)
        view.group.visible = false
        if (!foes.length) view.tint(skin)
        foes.push({ view, size, last: { ...none }, step: { ...none }, wake: 0, pushed: 0 })
      }
    },
    reset() {
      for (const f of foes) {
        f.view.reset()
        f.view.group.visible = false
        f.pushed = 0
        Object.assign(f.last, none)
      }
      count = 0
      glance = 0
    },
    // snaps: moments of this hall, oldest first; the first two surround what is drawn now.
    draw(dt, snaps, k, time, level, me, dead, held) {
      const newest = snaps[snaps.length - 1]
      if (!newest) return
      count = newest.w.length
      this.prepare(count)
      for (let i = 0; i < foes.length; i++) {
        const f = foes[i]
        const on = i < count && snaps.length > 1
        f.view.group.visible = on
        if (!on) continue
        read(newest.w[i], f.last)
        for (let j = 0; j < 2; j++) {
          const s = snaps[j]
          if (s.t <= f.pushed || !s.w[i]) continue
          f.view.push(read(s.w[i], f.step), level)
          f.pushed = s.t
        }
        const mine = f.last.target === me.id
        eyes.x = me.x
        eyes.y = me.y + 1.3
        eyes.z = me.z
        f.view.update(dt, k, time, (mine || held) && !dead ? eyes : null, (!!f.step.lunging && (f.step.state === 'strike' || f.step.state === 'snatch')) || f.step.state === 'leap')
        const n = f.view.now
        f.wake -= dt
        if (f.wake < 0 && n.y > level - 1.5) {
          const fast = f.last.speed > 2.5
          // Lying in wait: a few bubbles over it, for whoever looks before they jump.
          if (f.last.state === 'ambush') fx.bubbles(n.x, level - 0.15, n.z, 3, 0.7), fx.spray(n.x, level + 0.05, n.z, 2)
          f.wake = fast ? 0.12 : 0.45
          ripples.add(n.x, n.z, (fast ? 2.9 : 2.2) * f.size, fast ? 1.5 : 1.8, fast ? 0.8 : 0.4)
        }
      }
    },
    happens(e, me) {
      if (HEARD[e.type] && Math.hypot(e.x - me.x, e.z - me.z) < 45 && (e.type !== 'notice' || e.id === me.id)) caption(HEARD[e.type], e.x, e.z)
      const at = { x: e.x, z: e.z }
      const close = clamp01(1 - Math.hypot(e.x - me.x, e.z - me.z) / 26)
      const small = e.k > 0
      const rate = small ? 1.35 : 1
      if (e.type === 'notice') {
        if (e.id === me.id) sound.play('notice', { gain: 0.9, rate })
      } else if (e.type === 'rise' || e.type === 'roused') {
        sound.play('surge', { at, reach: 42, gain: 0.9, rate })
        sound.play('stare', { gain: 0.35 + 0.5 * close, rate })
        ripples.splash(e.x, e.z, 4.2)
        fx.splash(e.x, e.z, 0.45)
        view.shake(0.18 * close)
        glance = 1.6
        glanceAt = foes[e.k ?? 0]
      } else if (e.type === 'warn') {
        sound.play('growl', { at, reach: 40, rate })
        sound.play('surge', { at, reach: 36, rate: 1.35, gain: 0.8 })
        ripples.splash(e.x, e.z, 3.8)
        fx.splash(e.x, e.z, 0.55)
        view.shake(0.3 * close)
      } else if (e.type === 'shadow') {
        // The only sign of an ambush: small, and right where it is.
        sound.play('bubbles', { at, reach: 26, gain: 0.8, rate: 0.8 * rate })
        ripples.add(e.x, e.z, 2.6, 2.2, 0.8)
        fx.bubbles(e.x, me.y > 0 ? -0.2 : -1, e.z, 8, 0.9)
      } else if (e.type === 'tremble') {
        sound.play('clank', { at, reach: 34, rate: 0.7 })
        sound.play('groan', { at, reach: 34, gain: 0.8, rate: 1.6 })
        for (let i = 0; i < 4; i++) fx.dust(e.x, 1.1, e.z + (i - 1.5) * 1.2, 3)
        if (e.id === me.id) view.shake(0.35)
      } else if (e.type === 'ram') {
        sound.play('gate', { at, reach: 44, rate: 1.4 })
        sound.play('surge', { at, reach: 40, rate: 1.4 })
        ripples.splash(e.x, e.z, 5)
        fx.splash(e.x, e.z, 0.9)
        view.shake(0.8 * close)
      } else if (e.type === 'leap') {
        sound.play('lunge', { at, reach: 50, rate: 1.1 * rate })
        sound.play('splash', { at, reach: 50, rate: 0.9 })
        ripples.splash(e.x, e.z, 6)
        fx.splash(e.x, e.z, 1)
        view.shake(close)
        glance = 1
        glanceAt = foes[e.k ?? 0]
      } else if (e.type === 'lunge') {
        sound.play('lunge', { at, reach: 46, rate })
        sound.play('splash', { at, reach: 46 })
        ripples.splash(e.x, e.z, 5)
        fx.splash(e.x, e.z, 1)
        view.shake(0.9 * close)
      } else if (e.type === 'miss') {
        sound.play('snap', { at, reach: 34, rate })
        sound.play('splash', { at, reach: 34, rate: 0.8 })
        ripples.splash(e.x, e.z, 5)
        fx.splash(e.x, e.z, 0.8)
      } else if (e.type === 'snap') sound.play('snap', { at, reach: 34, rate })
      else if (e.type === 'fright') {
        sound.play('growl', { at, reach: 40, rate: 1.5 })
        ripples.splash(e.x, e.z, 4)
        fx.splash(e.x, e.z, 0.6)
      } else if (e.type === 'sink') {
        sound.play('surge', { at, reach: 34, gain: 0.5, rate: 0.8 })
        ripples.splash(e.x, e.z, 3.4)
      } else if (e.type === 'catch' && e.id !== me.id) {
        sound.play('snap', { at, reach: 50 })
        sound.play('splash', { at, reach: 50, rate: 0.75 })
        ripples.splash(e.x, e.z, 5)
        fx.splash(e.x, e.z, 1)
      }
    },
    // How frightening it is to be `me` right now: fear for the picture, the rest for the music.
    feel(dt, me, inHall, night, held, dead) {
      let f = 0
      let dread = inHall ? 0.14 + 0.16 * night : 0
      let chase = 0
      let panic = 0
      for (let i = 0; i < count; i++) {
        const { view: v, last } = foes[i]
        const d = Math.hypot(v.now.x - me.x, v.now.z - me.z)
        const near = clamp01(1 - d / 30)
        const mine = last.target === me.id
        if (inHall) dread = Math.max(dread, 0.14 + 0.16 * night + 0.3 * near)
        if (dead || !inHall) continue
        if (last.state === 'hunt' && mine) {
          f = Math.max(f, 0.55 + 0.3 * clamp01(1 - d / 16))
          dread = Math.max(dread, 0.9)
          chase = 1
          panic = Math.max(panic, clamp01(1 - d / 11) * 0.5)
        } else if ((last.state === 'strike' || last.state === 'leap' || last.state === 'snatch') && mine) f = dread = chase = panic = 1
        else if (last.state === 'shake' && mine) {
          f = Math.max(f, 0.6)
          dread = Math.max(dread, 0.9)
        } else if (last.state === 'watch') {
          f = Math.max(f, 0.2 + 0.35 * near)
          dread = Math.max(dread, 0.75)
        } else if (last.state === 'lose' && mine) {
          f = Math.max(f, 0.4)
          dread = Math.max(dread, 0.6)
        }
      }
      if (held) f = dread = 1
      mood.fear += (f - mood.fear) * (1 - Math.exp(-(f > mood.fear ? 6 : 1.3) * dt))
      mood.dread = dread
      mood.chase = held || dead ? 0 : chase
      mood.panic = held || dead ? 0 : panic
    },
    // The eye is drawn, a little, to what has just come out of the water.
    pull(dt, me, still) {
      if (glance <= 0 || !glanceAt) return
      glance -= dt
      const n = glanceAt.view.now
      const off = wrap(Math.atan2(-(n.x - me.x), -(n.z - me.z)) - view.yaw)
      if (Math.abs(off) < 1.5 && still) view.pull(view.yaw + off, view.pitch, (1 - Math.exp(-1.1 * dt)) * 0.6)
    },
    // Whatever swims below lets go of some air.
    breathe(eyeY, level) {
      for (let i = 0; i < count; i++) {
        if (Math.random() > 0.5) continue
        const n = foes[i].view.now
        if (n.y < level - 0.8 && (eyeY < level || foes[i].last.speed > 3)) fx.bubbles(n.x, n.y + 1, n.z, 2, 0.6)
        else if (n.y > level + 0.2) fx.spray(n.x, n.y - 0.6, n.z, 2)
      }
    },
    dispose() {
      for (const f of foes) f.view.dispose()
      foes.length = 0
    },
  }
}
