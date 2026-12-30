// Draws the worm from what its mind says: the head goes there, and 16 m of body follow the way the
// head has swum. The body is one mesh bent in the vertex shader along a chain of points.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshPhongMaterial, Vector3 } from 'three'
import { inAir } from '../world/air.js'
import { createHead } from './head.js'

const N = 28 // points along the body
const GAP = 0.6 // m between them
const RINGS = 78
const SIDES = 14
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function bodyGeometry(size) {
  const along = new Float32Array((RINGS + 1) * (SIDES + 1) * 3) // point index, angle, radius
  const col = new Float32Array(along.length)
  const idx = []
  const c = new Color()
  const skin = new Color('#b1889a')
  const belly = new Color('#d6bcc2')
  const dark = new Color('#4d3547')
  let k = 0
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS
    const r = (0.66 + 0.3 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5)) * (1 - Math.max(0, (t - 0.45) / 0.55) ** 1.6 * 0.95) * (1 + 0.035 * Math.sin(i * 1.55))
    const stripe = Math.sin(t * 62 + Math.sin(t * 17) * 1.2)
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2
      const up = Math.sin(a)
      along.set([t * (N - 1), a, r * size], k * 3)
      c.copy(skin).lerp(belly, clamp(-up, 0, 1) * 0.7)
      if (stripe > 0.35) c.lerp(dark, clamp((stripe - 0.35) * 2.6, 0, 1) * clamp(0.45 + up * 0.7, 0, 0.92))
      if (t < 0.13) c.lerp(dark, 0.6 * clamp(Math.sin(a * 2 + 1) * 1.4, 0, 1)) // the patch on its neck
      c.toArray(col, k * 3)
      k++
    }
  }
  const w = SIDES + 1
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) idx.push(i * w + j, i * w + j + 1, (i + 1) * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(along, 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(along.length), 3))
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

function bodyMaterial(spine, side) {
  const m = new MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: '#46525a' })
  m.onBeforeCompile = (s) => {
    s.uniforms.uSpine = { value: spine }
    s.uniforms.uSide = { value: side }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSpine[${N}];
        uniform vec3 uSide[${N}];
        vec3 wormAt(float s) {
          int i = int(clamp(floor(s), 0.0, ${N - 2}.0));
          float f = s - float(i);
          vec3 a = uSpine[max(i - 1, 0)], b = uSpine[i], c = uSpine[i + 1], d = uSpine[min(i + 2, ${N - 1})];
          return 0.5 * (2.0 * b + (c - a) * f + (2.0 * a - 5.0 * b + 4.0 * c - d) * f * f + (3.0 * b - a - 3.0 * c + d) * f * f * f);
        }`)
      .replace('#include <beginnormal_vertex>', `
        int wi = int(clamp(floor(position.x), 0.0, ${N - 2}.0));
        vec3 wMid = wormAt(position.x);
        vec3 wDir = normalize(wormAt(min(position.x + 0.15, ${N - 1}.0)) - wormAt(max(position.x - 0.15, 0.0)));
        vec3 wSide = mix(uSide[wi], uSide[wi + 1], position.x - float(wi));
        wSide = normalize(wSide - wDir * dot(wSide, wDir));
        vec3 wUp = cross(wDir, wSide);
        vec3 objectNormal = wSide * cos(position.y) + wUp * sin(position.y);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = wMid + objectNormal * position.z;')
  }
  return inAir(m, { shade: 0.45 })
}

// size: 1, or less for a younger one.
export function createWormView(scene, size = 1) {
  const L = GAP * size
  const points = Array.from({ length: N }, () => new Vector3(0, -4, 0)) // where the body is
  const spine = Array.from({ length: N }, () => new Vector3()) // and how it is drawn, with its wriggle
  const side = Array.from({ length: N }, () => new Vector3(1, 0, 0))
  const head = createHead()
  const root = new Group()
  const material = bodyMaterial(spine, side)
  const body = new Mesh(bodyGeometry(size), material)
  body.frustumCulled = false
  head.group.scale.setScalar(size)
  root.add(head.group, body)
  scene.add(root)
  const before = { x: 0, y: -4, z: 0, yaw: 0, mouth: 0, tilt: 0 }
  const after = { ...before }
  const now = { ...before, rise: 0 }
  const anchor = new Vector3()
  const dir = new Vector3()
  const look = { yaw: 0, pitch: 0 }
  let fresh = true
  let top = 0
  let nod = 0
  let swimming = 0
  let wave = 0

  return {
    now,
    group: root,
    // color: a worm skin out of the shop, or nothing for its own.
    tint(color) {
      for (const m of [material, head.material]) color ? m.color.set(color).multiplyScalar(1.25) : m.color.set('#ffffff')
    },
    // Another hall, another place: no swimming across.
    reset: () => (fresh = true),
    // The next known moment of the worm (20 a second). level: where the water is.
    push(w, level = 0) {
      Object.assign(before, after)
      for (const k in after) after[k] = w[k]
      after.y += level
      top = level
      if (fresh || Math.hypot(after.x - before.x, after.z - before.z) > 4) {
        Object.assign(before, after)
        points.forEach((p, i) => p.set(w.x - Math.sin(w.yaw) * L * i, w.y - 1, w.z - Math.cos(w.yaw) * L * i))
        fresh = false
      }
    },
    // k = how far between the last two thoughts; eyes = what it looks at, or null.
    update(dt, k, time, eyes, lunging) {
      const speed = Math.hypot(after.x - before.x, after.z - before.z) / 0.05
      for (const n of ['x', 'y', 'z', 'mouth', 'tilt']) now[n] = before[n] + (after[n] - before[n]) * k
      now.yaw = before.yaw + wrap(after.yaw - before.yaw) * k
      const rise = (now.rise = clamp((now.y - top + 0.9) / 2, 0, 1)) // 0 swimming, 1 standing out of the water
      swimming += (clamp(speed / 3, 0, 1.4) - swimming) * (1 - Math.exp(-4 * dt))
      wave += dt * (1.2 + swimming * 5)

      const g = head.group
      g.position.set(now.x, now.y + Math.sin(time * 1.1) * 0.05 * rise, now.z)
      let pitch = 0
      let watch = null
      if (eyes) {
        const dx = eyes.x - now.x
        const dz = eyes.z - now.z
        const d = Math.hypot(dx, dz)
        look.yaw = wrap(Math.atan2(dx, dz) - now.yaw)
        look.pitch = Math.atan2(eyes.y - now.y, d)
        watch = Math.abs(look.yaw) < 1.4 ? look : null
        pitch = -look.pitch * 0.5
      }
      nod += ((lunging ? -0.25 : clamp(pitch, -0.5, 0.5)) * (0.3 + rise * 0.7) - nod) * (1 - Math.exp(-6 * dt))
      g.rotation.set(nod, now.yaw, now.tilt, 'YXZ')
      head.pose(dt, now.mouth, watch, time)

      // The body hangs from the back of the head and is pulled along like a rope.
      anchor.set(0, -0.95 - now.mouth * 0.12, -0.42 - now.mouth * 0.34).multiplyScalar(size).applyQuaternion(g.quaternion).add(g.position)
      points[0].copy(anchor)
      const fall = 1 - Math.exp(-3.5 * dt)
      const fx = Math.sin(now.yaw)
      const fz = Math.cos(now.yaw)
      for (let i = 1; i < N; i++) {
        const p = points[i]
        const q = points[i - 1]
        if (i < 6 && rise > 0.05) {
          // A raised neck stands over the water instead of trailing.
          const hold = rise * (1 - Math.exp(-6 * dt)) * (1 - i / 7)
          p.x += (anchor.x - fx * i * 0.16 - p.x) * hold
          p.z += (anchor.z - fz * i * 0.16 - p.z) * hold
        }
        const low = now.y - 1 + (top - 1.15 - (now.y - 1)) * rise + (i > 8 ? rise * 0.75 * Math.sin(i * 0.8 + time * 0.5) : 0)
        const want = Math.max(low, anchor.y - i * L * 0.97 * rise - (1 - rise) * 0.05 * i)
        p.y += (want - p.y) * fall
        dir.subVectors(p, q)
        const d = dir.length() || 1
        p.copy(q).addScaledVector(dir, L / d)
      }
      // Its wriggle, and a frame that never twists.
      side[0].set(1, 0, 0).applyQuaternion(g.quaternion)
      for (let i = 0; i < N; i++) {
        dir.subVectors(points[Math.max(0, i - 1)], points[Math.min(N - 1, i + 1)]).normalize()
        if (i) side[i].copy(side[i - 1])
        side[i].addScaledVector(dir, -side[i].dot(dir)).normalize()
        spine[i].copy(points[i]).addScaledVector(side[i], Math.sin(wave - i * 0.5) * 0.3 * Math.min(1, i / 6) * (0.35 + swimming * 0.65))
      }
    },
    points,
    dispose() {
      root.removeFromParent()
      head.dispose()
      body.geometry.dispose()
      material.dispose()
    },
  }
}
