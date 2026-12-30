// The pool monster and its little skins. An original character: a long pink worm with a lumpy bald
// head, mismatched bulging eyes and far too many small teeth. Everything bends in the vertex shader.
import { BufferAttribute, CatmullRomCurve3, Color, MeshLambertMaterial, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { Model, ball, cyl, merge } from './bake.js'
import { SKINS } from '../shared/economy.js'

const c = new Color()
const d = new Color()

// A ringed body along a curve; colorAt(t, ring) picks the colour at 0..1 along it.
function body(points, radiusAt, colorAt, segments, sides) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
  const g = new TubeGeometry(curve, segments, 1, sides)
  const a = g.attributes.position
  const centre = new Vector3()
  const col = new Float32Array(a.count * 3)
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    curve.getPointAt(t, centre)
    const r = radiusAt(t)
    colorAt(t, i)
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j
      a.setXYZ(k, centre.x + (a.getX(k) - centre.x) * r, centre.y + (a.getY(k) - centre.y) * r, centre.z + (a.getZ(k) - centre.z) * r)
      c.toArray(col, k * 3)
    }
  }
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

// `bend` = how freely each vertex sways (0 at the root, 1 at the head).
function withBend(g, bend) {
  const a = g.attributes.position
  const out = new Float32Array(a.count)
  for (let i = 0; i < a.count; i++) out[i] = bend(a.getX(i), a.getY(i), a.getZ(i))
  g.setAttribute('aBend', new BufferAttribute(out, 1))
  return g
}

// Head centred on the origin, looking toward +Z, about 2 wide.
export function wormHead(m, skin = '#f1aeb7', dark = '#cf7f8d') {
  const skull = new SphereGeometry(1, 26, 20)
  const a = skull.attributes.position
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i)
    const y = a.getY(i)
    const z = a.getZ(i)
    const top = Math.max(0, y)
    const lump = 1 + 0.05 * Math.sin(x * 5 + 1) * Math.cos(z * 4) * top
    // Tall cranium, pinched cheeks, long chin.
    a.setXYZ(i, x * (0.98 + top * 0.12 - Math.max(0, -y) * 0.3) * lump, y * (y > 0 ? 1.42 : 1.15) * lump, z * (0.95 + top * 0.12) + (y < 0 ? 0.18 * -y : 0))
  }
  skull.computeVertexNormals()
  m.add(skull, { color: skin })
  // Eye sockets, eyes (one bigger than the other), pupils looking slightly apart.
  for (const [x, y, r, px] of [[-0.42, 0.32, 0.36, -0.03], [0.44, 0.38, 0.43, 0.06]]) {
    m.add(ball(18, 12), { at: [x, y, 0.72], size: [r * 2.35, r * 2.35, 0.7], color: dark })
    m.add(ball(20, 14), { at: [x, y, 0.84], size: r * 1.95, color: '#fffdf2' })
    m.add(ball(14, 10), { at: [x + px, y, 0.84 + r * 0.8], size: [r * 0.72, r * 0.72, r * 0.5], color: '#0c0c12' })
    m.add(ball(8, 6), { at: [x + px - 0.05, y + 0.07, 0.84 + r * 1.02], size: r * 0.2, color: '#ffffff' })
  }
  for (const x of [-0.09, 0.09]) m.add(ball(8, 6), { at: [x, -0.14, 1.0], size: [0.08, 0.14, 0.1], color: '#6b2f40' })
  // A wide crooked grin.
  const lip = body([[-0.62, -0.32, 0.72], [-0.34, -0.62, 1.02], [0.05, -0.7, 1.12], [0.4, -0.58, 1.0], [0.66, -0.2, 0.7]], (t) => 0.1 + 0.05 * Math.sin(t * Math.PI), () => c.set('#8d4a8f'), 24, 8)
  m.parts.push(lip)
  const mouth = body([[-0.52, -0.33, 0.8], [-0.3, -0.52, 1.04], [0.05, -0.58, 1.13], [0.36, -0.48, 1.02], [0.56, -0.2, 0.78]], (t) => 0.09 * Math.sin(t * Math.PI) + 0.02, () => c.set('#2a0d1e'), 20, 6)
  m.parts.push(mouth)
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9
    const x = -0.46 + t * 0.94
    const y = -0.34 - Math.sin(t * Math.PI) * 0.2 + (t - 0.5) * 0.12
    const z = 0.86 + Math.sin(t * Math.PI) * 0.31
    m.add(cyl(6, 0.35), { at: [x, y, z], size: [0.1, 0.17, 0.09], rot: [Math.PI, 0, (t - 0.5) * 0.6], color: '#fff8dc' })
  }
  return m
}

// The big one: rises out of the pool, neck arched, body looping back into the water behind it.
export function monsterGeometry() {
  const m = new Model()
  wormHead(m)
  for (const g of m.parts) {
    g.scale(1.25, 1.25, 1.25)
    g.rotateX(0.16)
    g.translate(0, 5.6, 1.55)
  }
  const head = withBend(merge(m.parts), () => 1)
  const rings = (n, a, b) => (t, i) => c.set(a).lerp(d.set(b), i % n === 0 ? 1 : i % n === 1 ? 0.35 : 0)
  const neck = body(
    [[0, -1.6, -0.6], [0, 0.4, -0.5], [0, 2, 0], [0, 3.6, 0.5], [0, 4.7, 1.0], [0, 5.4, 1.4]],
    (t) => (1.42 - t * 0.55) * (1 + 0.05 * Math.sin(t * 90)),
    rings(4, '#f1b3ba', '#c97a88'),
    72,
    18,
  )
  withBend(neck, (x, y) => Math.min(1, Math.max(0, (y + 0.4) / 5.4)))
  // Two loops of tail breaking the surface.
  const loop = (at, size, r) =>
    withBend(
      body([[at - size, -1.4, -2.2], [at - size * 0.8, 0.7, -2.4], [at, 1.5 * (size / 1.7), -2.6], [at + size * 0.8, 0.6, -2.4], [at + size, -1.4, -2.2]], () => r, rings(4, '#eeb0b8', '#c97a88'), 44, 14),
      (x, y) => 0.12 + Math.max(0, y) * 0.05,
    )
  // Little useless arms gripping the rim.
  const arm = (s) => {
    const g = body([[s * 1.0, 1.7, 0.1], [s * 1.9, 1.5, 0.9], [s * 1.75, 0.55, 2.2]], (t) => 0.27 - t * 0.08, () => c.set('#eeb0b8'), 18, 10)
    const hand = new Model()
    for (let i = -1; i <= 1; i++) hand.add(ball(8, 6), { at: [s * 1.75 + i * 0.2, 0.48, 2.42], size: [0.2, 0.22, 0.5], color: '#e79fa9' })
    return withBend(merge([g, ...hand.parts].map((p) => (p.deleteAttribute('uv'), p))), () => 0.08)
  }
  return merge([head, neck, loop(4.6, 1.7, 0.82), loop(8.2, 1.25, 0.55), arm(1), arm(-1)])
}

// The game's classic shop-window worm, thin and curling, in the colours of a skin.
export function miniWorm(id) {
  const base = SKINS[id].color
  const bands = { classic: '#d98c98', toxic: '#2f7d1d', gold: '#e09400', lava: '#3b1210', cosmic: '#0b0733' }[id]
  const m = new Model()
  m.add(ball(18, 14), { at: [0, 0.62, 0.06], size: [0.46, 0.54, 0.48], color: base })
  for (const x of [-0.1, 0.11]) {
    m.add(ball(12, 9), { at: [x, 0.66, 0.25], size: 0.16, color: '#ffffff' })
    m.add(ball(8, 6), { at: [x, 0.66, 0.325], size: 0.07, color: '#101018' })
  }
  m.add(ball(10, 6), { at: [0, 0.5, 0.27], size: [0.2, 0.05, 0.06], color: bands })
  if (id === 'cosmic') for (let i = 0; i < 14; i++) m.add(ball(5, 4), { at: [Math.sin(i * 2.4) * 0.225, 0.62 + Math.cos(i * 1.7) * 0.22, Math.cos(i * 2.4) * 0.19 - 0.03], size: 0.035, color: i % 3 ? '#9ff3ff' : '#ff8cf0' })
  const tail = body(
    [[0, 0.5, 0], [0.04, 0.25, -0.05], [-0.12, 0, 0.02], [0.1, -0.25, 0.08], [0.02, -0.5, -0.06], [0.24, -0.74, 0.02], [0.46, -0.8, 0.1]],
    (t) => 0.125 * (1 - t * 0.86),
    (t, i) => c.set(i % 4 < 2 ? base : bands),
    56,
    9,
  )
  m.parts.push(tail)
  return merge(m.parts)
}

// Sways everything that carries aBend. One uniform drives the whole animal.
export function monsterMaterial() {
  const mat = new MeshLambertMaterial({ vertexColors: true })
  const time = { value: 0 }
  const look = { value: 0 } // yaw the head turns toward the player
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time
    s.uniforms.uLook = look
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBend;\nuniform float uTime;\nuniform float uLook;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        float turn = uLook * aBend * aBend;
        float ct = cos(turn), st = sin(turn);
        objectNormal.xz = mat2(ct, -st, st, ct) * objectNormal.xz;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.xz = mat2(ct, -st, st, ct) * transformed.xz;
        float b = aBend * aBend;
        transformed.x += sin(uTime * 1.1 + aBend * 1.6) * 0.75 * b;
        transformed.z += sin(uTime * 0.73 + 1.0) * 0.4 * b;
        transformed.y += sin(uTime * 1.7 + position.x * 0.6) * (0.1 + 0.16 * b);`,
      )
  }
  return { mat, time, look }
}
