// What a body does in the water, on a ledge and when it throws: poses laid over the hub's walking
// animator, using the same rig. Blended in and out, never snapped.
import { PoseBuffer } from '../../avatar/rig.js'

const ease = (t) => t * t * (3 - 2 * t)

export function createStrokes(actor) {
  const mine = new PoseBuffer()
  const out = new PoseBuffer()
  let weight = 0
  let phase = 0
  let crawl = 0
  let kind = 'swim'
  let thrown = 0
  let pushing = 0
  let struck = 0
  let chill = 0
  return {
    throw: () => (thrown = 1),
    push: () => (pushing = 1),
    struck: () => (struck = 1),
    // Lean of the whole body for this frame, radians forward.
    lean: 0,
    update(dt, b, fear, time) {
      if (!dt) return
      const rig = actor.animator?.rig
      if (b.mode === 'swim' || b.mode === 'climb') kind = b.mode
      const want = b.mode === 'swim' || b.mode === 'climb' ? 1 : 0
      weight += (want - weight) * (1 - Math.exp(-(want ? 10 : 9) * dt))
      const speed = Math.hypot(b.vx, b.vz)
      crawl += (Math.min(1, speed / 1.8) - crawl) * (1 - Math.exp(-5 * dt))
      phase += dt * (b.under ? 4.2 : 2.4 + speed * 1.9)
      this.lean += ((b.mode === 'swim' ? 0.18 + crawl * 1.12 : b.mode === 'climb' ? 0.3 : 0) - this.lean) * (1 - Math.exp(-7 * dt))
      thrown = Math.max(0, thrown - dt * 2.8)
      pushing = Math.max(0, pushing - dt * 2.4)
      struck = Math.max(0, struck - dt * 1.3)
      chill += ((fear > 0.45 && b.mode === 'ground' && speed < 1 ? 1 : 0) - chill) * (1 - Math.exp(-3 * dt))
      if (!rig || (weight < 0.01 && !thrown && !pushing && !struck && chill < 0.02)) return
      mine.reset()
      if (kind === 'swim') {
        const s = Math.sin(phase)
        const o = Math.cos(phase)
        const k = crawl
        const t = 1 - k
        if (b.under) {
          // Breaststroke, long and quiet.
          const pull = ease(0.5 + 0.5 * s)
          for (const [n, d] of [['L', 1], ['R', -1]]) {
            mine.set(`Arm${n}1`, -2.75 + pull * 1.3, 0, d * (0.12 + pull * 1.05))
            mine.set(`Arm${n}2`, 0.15 + pull * 0.75)
            mine.set(`Leg${n}1`, -0.1 - (1 - pull) * 0.55, 0, d * (1 - pull) * 0.35)
            mine.set(`Leg${n}2`, 0.15 + (1 - pull) * 1)
          }
        } else {
          // Front crawl while moving, treading water while not.
          mine.set('ArmL1', -1.55 * k - Math.cos(phase) * 1.45 * k - t * 0.55, 0, 0.18 * k + t * (0.75 + 0.35 * s))
          mine.set('ArmR1', -1.55 * k + Math.cos(phase) * 1.45 * k - t * 0.55, 0, -0.18 * k - t * (0.75 + 0.35 * s))
          mine.set('ArmL2', (0.35 + 0.55 * Math.max(0, s)) * k + t * 0.6)
          mine.set('ArmR2', (0.35 + 0.55 * Math.max(0, -s)) * k + t * 0.6)
          const kick = Math.sin(phase * 2.6)
          mine.set('LegL1', kick * 0.36 * k + t * (-0.35 + 0.35 * o))
          mine.set('LegR1', -kick * 0.36 * k + t * (-0.35 - 0.35 * o))
          mine.set('LegL2', 0.22 * k + t * (0.55 + 0.35 * s))
          mine.set('LegR2', 0.22 * k + t * (0.55 - 0.35 * s))
          mine.set('Spine1', 0, 0.2 * o * k)
          mine.set('Neck1', -0.55 * k, 0.12 * o * k)
        }
      } else {
        // Both hands on the edge, push, one knee up.
        const t = b.climb ? b.climb.t : 1
        const push = ease(Math.min(1, t * 1.4))
        for (const [n, d] of [['L', 1], ['R', -1]]) {
          mine.set(`Arm${n}1`, -2.5 + push * 2.2, 0, d * 0.25)
          mine.set(`Arm${n}2`, 0.3 + Math.sin(push * Math.PI) * 0.8)
        }
        const knee = Math.sin(Math.min(1, t * 1.15) * Math.PI)
        mine.set('LegR1', -1.35 * knee)
        mine.set('LegR2', 1.5 * knee)
        mine.set('Spine1', 0.35 * Math.sin(push * Math.PI))
      }
      out.lerpBetween(actor.animator.output, mine, weight)
      if (thrown) {
        const t = 1 - thrown
        const w = Math.sin(Math.min(1, t * 1.05) * Math.PI)
        out.add('ArmR1', (t < 0.35 ? 1.1 : -2.4) * w)
        out.add('ArmR2', 0.6 * w)
        out.add('Spine1', 0.1 * w, (t < 0.35 ? -0.35 : 0.4) * w)
      }
      if (pushing) {
        // Both hands forward, the back behind them.
        const w = Math.sin(Math.min(1, (1 - pushing) * 1.3) * Math.PI)
        for (const [n, d] of [['L', 1], ['R', -1]]) {
          out.add(`Arm${n}1`, -1.6 * w, 0, d * -0.12 * w)
          out.add(`Arm${n}2`, 0.15 * w)
        }
        out.add('Spine1', 0.42 * w)
        out.add('LegL1', -0.5 * w)
      }
      if (struck) {
        // Arms flailing, falling backward.
        const w = ease(Math.min(1, struck * 1.6))
        const f = Math.sin(time * 19) * 0.6
        out.add('ArmL1', (-1.7 + f) * w, 0, 0.7 * w)
        out.add('ArmR1', (-1.7 - f) * w, 0, -0.7 * w)
        out.add('Spine1', -0.35 * w)
        out.add('LegL1', (-0.5 + f * 0.6) * w)
        out.add('LegR1', (-0.5 - f * 0.6) * w)
      }
      if (chill > 0.02) {
        // The worm is near: arms in, shaking.
        const q = Math.sin(time * 46) * 0.05 * chill
        out.add('ArmL1', -0.75 * chill + q, 0, -0.28 * chill)
        out.add('ArmR1', -0.75 * chill - q, 0, 0.28 * chill)
        out.add('ArmL2', 1.15 * chill)
        out.add('ArmR2', 1.15 * chill)
        out.add('Spine1', 0.12 * chill, q)
        out.add('Neck1', 0.1 * chill, -q)
      }
      rig.applyPose(out)
    },
  }
}
