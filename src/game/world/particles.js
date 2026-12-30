// Every particle of the game: one pool, one draw call, nothing created while playing. Some shine
// (added), some cover; drops that meet the water vanish and leave a ring.
import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DynamicDrawUsage, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial } from 'three'
import { AIR_GLSL, air } from './air.js'

const MAX = 900
const DOT = 0
const DROP = 1 // hard and round, stretched while it falls
const RING = 2 // a bubble
const FLAKE = 3 // confetti
const CONFETTI = [[1, 0.3, 0.43], [1, 0.82, 0.24], [0.24, 0.86, 0.52], [0.27, 0.71, 1], [0.77, 0.42, 1]]

export function createParticles(scene, solids, onDrop) {
  const pos = new Float32Array(MAX * 3)
  const col = new Float32Array(MAX * 4)
  const kind = new Float32Array(MAX * 3) // size, shape, shine
  const vel = new Float32Array(MAX * 3)
  const more = Array.from({ length: MAX }, () => ({ life: 0, span: 1, size: 0, grow: 0, gravity: 0, drag: 0, alpha: 1, wet: false }))
  let next = 0
  let alive = 0
  let amount = 1
  const g = new BufferGeometry()
  const attr = (name, a, n) => {
    const b = new BufferAttribute(a, n)
    b.setUsage(DynamicDrawUsage)
    g.setAttribute(name, b)
    return b
  }
  const aPos = attr('position', pos, 3)
  const aCol = attr('aColor', col, 4)
  const aKind = attr('aKind', kind, 3)
  const material = new ShaderMaterial({
    uniforms: { ...air, uScale: { value: 500 } },
    vertexShader: `attribute vec4 aColor; attribute vec3 aKind; varying vec4 vC; varying vec2 vK; varying float vD; varying vec3 vW; uniform float uScale;
      void main() { vec4 p = viewMatrix * vec4(position, 1.0); vW = position; vD = -p.z; gl_Position = projectionMatrix * p; gl_PointSize = min(aKind.x * uScale / vD, 150.0); vC = aColor; vK = aKind.yz; }`,
    fragmentShader: `varying vec4 vC; varying vec2 vK; varying float vD; varying vec3 vW; ${AIR_GLSL}
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); float a;
        if (vK.x < 0.5) a = smoothstep(1.0, 0.0, r);
        else if (vK.x < 1.5) a = smoothstep(1.0, 0.55, length(p * vec2(2.4, 1.0)));
        else if (vK.x < 2.5) a = smoothstep(0.24, 0.05, abs(r - 0.72)) + 0.5 * smoothstep(0.3, 0.0, length(p - vec2(-0.28, -0.32)));
        else a = step(max(abs(p.x), abs(p.y * 1.8)), 0.9);
        // Never a disc in the face.
        a *= vC.a * smoothstep(0.35, 1.3, vD) * (1.0 - smoothstep(uNear, uFar, vD));
        if (a < 0.008) discard;
        gl_FragColor = vec4(vC.rgb * a, a * (1.0 - vK.y));
      }`,
    transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  })
  const points = new Points(g, material)
  points.frustumCulled = false
  points.renderOrder = 6
  points.name = 'particles'
  scene.add(points)

  function emit(x, y, z, vx, vy, vz, c, size, life, shape, { shine = 0, gravity = 0, drag = 0, grow = 0, alpha = 1, wet = false } = {}) {
    const i = next
    next = (next + 1) % MAX
    const o = more[i]
    if (o.life <= 0) alive++
    const j = i * 3
    pos[j] = x
    pos[j + 1] = y
    pos[j + 2] = z
    vel[j] = vx
    vel[j + 1] = vy
    vel[j + 2] = vz
    col[i * 4] = c[0]
    col[i * 4 + 1] = c[1]
    col[i * 4 + 2] = c[2]
    kind[j + 1] = shape
    kind[j + 2] = shine
    o.life = o.span = life
    o.size = size
    o.grow = grow
    o.gravity = gravity
    o.drag = drag
    o.alpha = alpha
    o.wet = wet
  }
  const R = (a) => (Math.random() * 2 - 1) * a
  const many = (n, fn) => {
    for (let i = Math.max(1, Math.round(n * amount)); i > 0; i--) fn(i)
  }
  const FOAM = [0.86, 0.95, 0.95]
  const STEAM = [0.72, 0.76, 0.78]
  const fall = { gravity: -13, drag: 0.4, alpha: 0.85, wet: true }

  return {
    setAmount: (v) => (amount = v),
    resize: (h, fov) => (material.uniforms.uScale.value = h / (2 * Math.tan((fov * Math.PI) / 360))),
    // force 0..1: a swimmer falling in .. the worm lunging
    splash(x, z, force) {
      many(14 + force * 46, () => {
        const a = Math.random() * 6.3
        const s = (0.8 + Math.random() * 2.4) * (0.7 + force * 1.3)
        emit(x + Math.cos(a) * 0.3, solids.water.y + 0.05, z + Math.sin(a) * 0.3, Math.cos(a) * s, (2 + Math.random() * 3.6) * (0.7 + force * 0.9), Math.sin(a) * s, FOAM, 0.07 + Math.random() * 0.1 * (1 + force), 1.4, DROP, fall)
      })
      many(4 + force * 12, () => emit(x + R(0.5 + force), solids.water.y + 0.15, z + R(0.5 + force), R(1.2), 0.7 + Math.random(), R(1.2), FOAM, 0.7 + force, 0.7, DOT, { alpha: 0.32, drag: 2, grow: 1.4 }))
    },
    spray: (x, y, z, n = 2) => many(n, () => emit(x + R(0.5), y + R(0.5), z + R(0.5), R(0.6), 0.2, R(0.6), FOAM, 0.05 + Math.random() * 0.06, 1.3, DROP, fall)),
    bubbles: (x, y, z, n = 1, r = 0.25) => many(n, () => emit(x + R(r), y + R(r), z + R(r), R(0.25), 0.8 + Math.random() * 1.2, R(0.25), [0.75, 0.95, 0.96], 0.05 + Math.random() * 0.12, 1 + Math.random(), RING, { alpha: 0.75, drag: 0.6 })),
    drip: (x, y, z) => emit(x, y, z, 0, 0, 0, [0.78, 0.88, 0.9], 0.09, 3, DROP, { gravity: -9.5, alpha: 0.75, wet: true }),
    steam: (x, y, z, vx, vz) => emit(x + R(0.08), y, z + R(0.08), vx + R(0.12), 0.55 + Math.random() * 0.4, vz + R(0.12), STEAM, 0.35, 2.2 + Math.random(), DOT, { alpha: 0.2, drag: 0.7, grow: 3.4 }),
    mote: (x, y, z) => emit(x, y, z, R(0.08), -0.03 + R(0.05), R(0.08), [0.85, 0.9, 0.88], 0.035 + Math.random() * 0.03, 7, DOT, { alpha: 0.5, shine: 0.6 }),
    dust: (x, y, z, n = 3) => many(n, () => emit(x + R(0.18), y + 0.06, z + R(0.18), R(0.7), 0.3 + Math.random() * 0.3, R(0.7), STEAM, 0.3, 0.5, DOT, { alpha: 0.22, drag: 2.5, grow: 1.2 })),
    glint: (x, y, z) => emit(x + R(0.3), y + Math.random() * 0.35, z + R(0.3), 0, 0.25, 0, [0.9, 1, 0.96], 0.12, 0.9, DOT, { alpha: 0.8, shine: 1 }),
    pickUp: (x, y, z) => many(16, (i) => emit(x, y, z, Math.cos(i) * 1.6, 1.4 + Math.random() * 1.6, Math.sin(i) * 1.6, [0.92, 1, 0.97], 0.13, 0.7, DOT, { alpha: 0.9, shine: 1, gravity: -4 })),
    spark(x, y, z, k) {
      emit(x + R(0.04), y + 0.1, z + R(0.04), R(0.5), 0.9 + Math.random() * 1.4, R(0.5), [1, 0.62, 0.25], 0.05 + Math.random() * 0.05, 0.35 + Math.random() * 0.4, DOT, { shine: 1, gravity: -2, alpha: k })
      if (Math.random() < 0.3) emit(x, y + 0.3, z, R(0.2), 0.8, R(0.2), [0.5, 0.12, 0.08], 0.3, 1.1, DOT, { alpha: 0.16 * k, grow: 2.4, drag: 0.5 })
    },
    clear() {
      for (const o of more) o.life = Math.min(o.life, 0.001)
    },
    setSolids: (s) => (solids = s),
    confetti: (x, y, z) => many(110, () => emit(x + R(1.6), y + R(0.4), z + R(1.6), R(3.2), 2.5 + Math.random() * 4.5, R(3.2), CONFETTI[(Math.random() * 5) | 0], 0.14, 2.6 + Math.random() * 1.2, FLAKE, { gravity: -4.2, drag: 1.1 })),
    update(dt) {
      points.visible = alive > 0
      if (!alive) return
      for (let i = 0; i < MAX; i++) {
        const o = more[i]
        if (o.life <= 0) continue
        o.life -= dt
        const j = i * 3
        const k = 1 - Math.min(1, o.drag * dt)
        vel[j] *= k
        vel[j + 1] = vel[j + 1] * k + o.gravity * dt
        vel[j + 2] *= k
        pos[j] += vel[j] * dt
        pos[j + 1] += vel[j + 1] * dt
        pos[j + 2] += vel[j + 2] * dt
        if (o.gravity < 0 && vel[j + 1] < 0) {
          const y = pos[j + 1]
          if (y < solids.water.y && solids.inWater(pos[j], pos[j + 2])) {
            if (o.wet && Math.random() < 0.16) onDrop(pos[j], pos[j + 2])
            o.life = 0
          } else if (y < 0.72 && y > 0.4 && solids.boxUnder(pos[j], y, pos[j + 2], 0.02, 0.4)) {
            if (kind[j + 1] === FLAKE) {
              pos[j + 1] = 0.72
              vel[j] = vel[j + 1] = vel[j + 2] = 0
              o.gravity = 0
            } else o.life = 0
          }
        }
        if (o.life <= 0) {
          alive--
          kind[j] = 0
          col[i * 4 + 3] = 0
          continue
        }
        const t = o.life / o.span
        col[i * 4 + 3] = o.alpha * Math.min(1, t * 2.5) * Math.min(1, (1 - t) * 14)
        kind[j] = o.size * (1 + o.grow * (1 - t))
      }
      aPos.needsUpdate = aCol.needsUpdate = aKind.needsUpdate = true
    },
    alive: () => alive,
    dispose: () => (points.removeFromParent(), g.dispose(), material.dispose()),
  }
}
