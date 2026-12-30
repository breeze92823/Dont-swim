// The game's camera: one boom that shrinks to nothing for first person, so switching is a glide.
import { BODY } from '../shared/game/tuning.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export function createCamera(camera) {
  let FAR = 5.4
  let scene = 0
  let yaw = 0
  let pitch = -0.12
  let first = false
  let chosen = false // the player switched by hand: stop switching for them
  let boom = FAR
  let clear = 1
  let y = null // smoothed feet height
  let dip = 0
  let time = 0
  let sway = 0
  const at = { x: 0, z: 0 }
  let shake = 0
  const api = {
    sensitivity: 1,
    calm: false,
    get yaw() {
      return yaw
    },
    get pitch() {
      return pitch
    },
    get first() {
      return first
    },
    // Is the avatar in the way of the view?
    get inside() {
      return boom < 1.1
    },
    // The world was moved under the player's feet: nothing to see.
    shift(x, z) {
      at.x -= x
      at.z -= z
    },
    set(nextYaw, nextPitch = -0.08) {
      yaw = nextYaw
      pitch = nextPitch
    },
    toggle() {
      first = !first
      chosen = true
    },
    shake: (v) => !api.calm && (shake = Math.min(1, shake + v)),
    // Turns the view toward a yaw and pitch, k = how much of the way this frame.
    pull(toYaw, toPitch, k) {
      yaw = wrap(yaw + wrap(toYaw - yaw) * k)
      pitch += (toPitch - pitch) * k
    },
    // For a body much larger than ours.
    setFar: (v) => (FAR = v),
    // A stage is behind us: step back for a moment and drift round.
    glide: () => !api.calm && (scene = 2.6),
    // Third person for a scene, whatever was chosen.
    away: (on) => (first = on ? false : first),
    // What the room asks for, unless the player has chosen.
    suggest(wantFirst) {
      if (!chosen) first = wantFirst
    },
    reset() {
      chosen = false
      y = null
    },
    look(dx, dy) {
      yaw = wrap(yaw - dx * 0.0042 * api.sensitivity)
      pitch = clamp(pitch - dy * 0.0042 * api.sensitivity, -1.45, 1.45)
    },
    zoom(notches) {
      if (notches < 0 && !first) api.toggle()
      else if (notches > 0 && first) api.toggle()
    },
    resize(w, h) {
      camera.aspect = w / h
      camera.fov = camera.aspect < 0.8 ? 82 : camera.aspect > 2 ? 64 : 70
      camera.updateProjectionMatrix()
    },
    update(dt, b, solids) {
      time += dt
      if (b.landed > 3 && !api.calm) dip = Math.min(0.3, b.landed * 0.022)
      dip *= Math.exp(-9 * dt)
      const swim = b.mode === 'swim'
      if (y === null || Math.abs(y - b.y) > 4 || Math.hypot(b.x - at.x, b.z - at.z) > 6) y = b.y
      y += (b.y - y) * (1 - Math.exp(-(b.mode === 'air' ? 40 : 16) * dt))
      at.x = b.x
      at.z = b.z
      sway += ((swim && !api.calm ? 1 : 0) - sway) * (1 - Math.exp(-4 * dt))
      const eye = y + BODY.eye - dip + Math.sin(time * 1.7) * 0.05 * sway

      scene = Math.max(0, scene - dt)
      const want = first && scene < 0.7 ? 0 : FAR * (camera.aspect < 0.8 ? 1.15 : 1)
      if (scene > 0) yaw = wrap(yaw + dt * 0.22 * Math.min(1, scene))
      boom += (want - boom) * (1 - Math.exp(-(scene > 0 ? 2.6 : 11) * dt))
      if (Math.abs(want - boom) < 0.01) boom = want
      const cp = Math.cos(pitch)
      const bx = Math.sin(yaw) * cp * boom
      const by = -Math.sin(pitch) * boom + Math.min(1, boom / FAR) * 0.35
      const bz = Math.cos(yaw) * cp * boom
      if (boom > 0.05) {
        const hit = solids.segment(b.x, eye, b.z, b.x + bx, eye + by, b.z + bz)
        const k = hit < 1 ? Math.max(0.05, hit - 0.06) : 1
        clear = k < clear ? k : clear + (k - clear) * (1 - Math.exp(-6 * dt))
      } else clear = 1
      let cy = eye + by * clear
      // Never exactly in the surface: it would be cut in half.
      const top = solids.water.y
      if (b.z < 0 && Math.abs(cy - top) < 0.12) cy = top + (b.under ? -0.12 : 0.12)
      if (boom > 0.5 && !b.under) cy = Math.max(cy, b.z < 0 && solids.inWater(b.x, b.z) ? top + 0.3 : 0.9)
      camera.position.set(b.x + bx * clear, cy, b.z + bz * clear)
      const s = shake * shake * 0.06
      shake = Math.max(0, shake - dt * 1.7)
      camera.rotation.set(pitch + Math.sin(time * 43) * s, yaw + Math.sin(time * 51 + 2) * s, Math.sin(time * 1.1) * 0.012 * sway + Math.sin(time * 37) * s * 0.6, 'YXZ')
    },
  }
  return api
}
