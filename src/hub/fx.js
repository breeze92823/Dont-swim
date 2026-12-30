// All particles: one pool, one draw call. Premultiplied blending lets the same batch hold glowing
// sparkles (add) and solid dust or confetti (cover).
import { BufferAttribute, BufferGeometry, CustomBlending, DynamicDrawUsage, OneFactor, OneMinusSrcAlphaFactor, AddEquation, Points, ShaderMaterial, Color } from 'three'

const MAX = 700
const c = new Color()

export function createFx(scene) {
  const pos = new Float32Array(MAX * 3)
  const col = new Float32Array(MAX * 4) // rgb, alpha
  const kind = new Float32Array(MAX * 3) // size, shape (0 dot, 1 star, 2 square), glow 0-1
  const vel = new Float32Array(MAX * 3)
  const life = new Float32Array(MAX)
  const span = new Float32Array(MAX)
  const grav = new Float32Array(MAX)
  const drag = new Float32Array(MAX)
  const size = new Float32Array(MAX)
  let next = 0
  let alive = 0
  let amount = 1

  const g = new BufferGeometry()
  const attr = (name, array, n) => {
    const a = new BufferAttribute(array, n)
    a.setUsage(DynamicDrawUsage)
    g.setAttribute(name, a)
    return a
  }
  const aPos = attr('position', pos, 3)
  const aCol = attr('aColor', col, 4)
  const aKind = attr('aKind', kind, 3)
  const material = new ShaderMaterial({
    uniforms: { uScale: { value: 500 } },
    vertexShader: `attribute vec4 aColor; attribute vec3 aKind; varying vec4 vColor; varying vec2 vKind; uniform float uScale;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
      gl_PointSize = min(aKind.x * uScale / -p.z, 180.0); vColor = aColor; vKind = aKind.yz; }`,
    fragmentShader: `varying vec4 vColor; varying vec2 vKind;
      void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a;
      if (vKind.x < 0.5) a = smoothstep(1.0, 0.0, length(p));
      else if (vKind.x < 1.5) { vec2 q = abs(p); a = clamp(0.05 / (q.x * q.y * 6.0 + 0.045) - 0.25, 0.0, 1.0) * smoothstep(1.0, 0.25, length(p)); }
      else a = step(max(abs(p.x), abs(p.y * 1.7)), 0.9);
      a *= vColor.a; if (a < 0.01) discard;
      gl_FragColor = vec4(vColor.rgb * a, a * (1.0 - vKind.y));
      #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  })
  const points = new Points(g, material)
  points.frustumCulled = false
  points.renderOrder = 5
  scene.add(points)

  function emit(x, y, z, vx, vy, vz, color, s, t, shape, glow, gravity = 0, dragK = 0) {
    const i = next
    next = (next + 1) % MAX
    if (life[i] <= 0) alive++
    pos[i * 3] = x
    pos[i * 3 + 1] = y
    pos[i * 3 + 2] = z
    vel[i * 3] = vx
    vel[i * 3 + 1] = vy
    vel[i * 3 + 2] = vz
    c.set(color)
    col[i * 4] = c.r
    col[i * 4 + 1] = c.g
    col[i * 4 + 2] = c.b
    kind[i * 3 + 1] = shape
    kind[i * 3 + 2] = glow
    size[i] = s
    life[i] = span[i] = t
    grav[i] = gravity
    drag[i] = dragK
  }
  const R = (a) => (Math.random() * 2 - 1) * a
  const many = (n, fn) => {
    for (let i = Math.max(1, Math.round(n * amount)); i > 0; i--) fn(i)
  }
  const CONFETTI = ['#ff4d6d', '#ffd23e', '#3ddc84', '#46b6ff', '#c46bff']

  return {
    setAmount: (v) => (amount = v),
    resize: (h, fov) => (material.uniforms.uScale.value = h / (2 * Math.tan((fov * Math.PI) / 360))),
    puff: (x, y, z, n = 1) => many(n, () => emit(x + R(0.15), y + 0.08, z + R(0.15), R(0.7), 0.4 + Math.random() * 0.4, R(0.7), '#c9c6bd', 0.42, 0.45, 0, 0, 0, 2)),
    land: (x, y, z) =>
      many(12, (i) => {
        const a = i * 0.55
        emit(x + Math.cos(a) * 0.3, y + 0.08, z + Math.sin(a) * 0.3, Math.cos(a) * 2.6, 0.5, Math.sin(a) * 2.6, '#d5d1c6', 0.5, 0.45, 0, 0, 0, 4)
      }),
    sparkle: (x, y, z, r, color = '#ffe07a', s = 0.5) => emit(x + R(r), y + R(r * 0.5), z + R(r), R(0.2), 0.5 + Math.random() * 0.6, R(0.2), color, s, 0.7 + Math.random() * 0.6, 1, 1),
    burst: (x, y, z, color, n = 26) => many(n, () => emit(x, y, z, R(4), 1 + Math.random() * 5, R(4), color, 0.55, 0.6 + Math.random() * 0.5, 1, 1, -7, 1)),
    coins: (x, y, z) => many(24, () => emit(x + R(0.3), y, z + R(0.3), R(2.6), 3.5 + Math.random() * 3.5, R(2.6), Math.random() < 0.5 ? '#ffc928' : '#fff0a0', 0.26, 0.9, 0, 0.15, -13)),
    confetti: (x, y, z) => many(70, () => emit(x + R(0.5), y, z + R(0.5), R(4.5), 4 + Math.random() * 6, R(4.5), CONFETTI[(Math.random() * 5) | 0], 0.2, 1.6 + Math.random(), 2, 0, -8, 1.4)),
    teleport: (x, z, color = '#7dffb0') =>
      many(40, (i) => {
        const a = i * 0.7
        emit(x + Math.cos(a) * 1.1, 0.1 + Math.random() * 0.4, z + Math.sin(a) * 1.1, -Math.cos(a) * 0.5, 2.5 + Math.random() * 4.5, -Math.sin(a) * 0.5, color, 0.5, 0.8 + Math.random() * 0.5, 1, 1)
      }),
    weather(kindName, x, z) {
      const w = { snow: ['#ffffff', 0.14, -1.6, 0], leaves: ['#e0862a', 0.24, -1.8, 2], confetti: [CONFETTI[(Math.random() * 5) | 0], 0.2, -2.2, 2], petals: ['#ff9ccb', 0.2, -1.3, 2], embers: ['#ff7a2a', 0.16, 1.2, 1] }[kindName]
      if (w) emit(x + R(14), w[2] < 0 ? 11 : 0.2, z + R(14), R(0.6), w[2], R(0.6), w[0], w[1], 6, w[3], kindName === 'embers' ? 1 : 0)
    },
    update(dt) {
      if (!alive) return (points.visible = false)
      points.visible = true
      for (let i = 0; i < MAX; i++) {
        if (life[i] <= 0) continue
        life[i] -= dt
        const j = i * 3
        if (life[i] <= 0) {
          alive--
          kind[j] = 0
          col[i * 4 + 3] = 0
          continue
        }
        const k = 1 - Math.min(1, drag[i] * dt)
        vel[j] *= k
        vel[j + 1] = vel[j + 1] * k + grav[i] * dt
        vel[j + 2] *= k
        pos[j] += vel[j] * dt
        pos[j + 1] += vel[j + 1] * dt
        pos[j + 2] += vel[j + 2] * dt
        if (pos[j + 1] < 0.03 && vel[j + 1] < 0) {
          pos[j + 1] = 0.03
          vel[j + 1] *= -0.35
          vel[j] *= 0.6
          vel[j + 2] *= 0.6
        }
        const t = life[i] / span[i]
        col[i * 4 + 3] = Math.min(1, t * 2.5) * (kind[j + 1] === 0 && kind[j + 2] === 0 ? 0.4 : 1)
        kind[j] = size[i] * (0.6 + 0.4 * t)
      }
      aPos.needsUpdate = aCol.needsUpdate = aKind.needsUpdate = true
    },
  }
}
