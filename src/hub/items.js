// 3D models of everything the player can own, built from small parts with vertex colours. The same
// models are held or worn in the hub, turn above the crates, and are photographed for the menus.
// Units: roughly 1 = the size of the thing; scaled where they are used.
import { CapsuleGeometry, ConeGeometry, LatheGeometry, MeshLambertMaterial, TubeGeometry, CatmullRomCurve3, Vector2, Vector3 } from 'three'
import { Model, ball, box, cyl, ring } from './bake.js'
import { SKINS } from '../shared/economy.js'
import { miniWorm } from './worm.js'

export const itemMaterial = new MeshLambertMaterial({ vertexColors: true })
const tube = (pts, r, seg = 16, sides = 8) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), seg, r, sides)
const lathe = (pts, sides = 18) => new LatheGeometry(pts.map((p) => new Vector2(...p)), sides)
const H = Math.PI / 2

const BUILD = {
  // --- Medic ---
  bandage: (m) =>
    m
      .add(cyl(20), { at: [0, 0, 0], size: [0.8, 0.5, 0.8], rot: [H, 0, 0], color: '#f6f1e4' })
      .add(ring(0.05, 22), { at: [0, 0, 0.25], size: [0.56, 0.56, 0.5], color: '#d9cfb8' })
      .add(cyl(14), { at: [0, 0, 0.01], size: [0.26, 0.53, 0.26], rot: [H, 0, 0], color: '#b9a98a' })
      .add(box(), { at: [0.36, -0.36, 0], size: [0.62, 0.07, 0.48], color: '#fffaf0' })
      .add(box(), { at: [0, 0.41, 0], size: [0.24, 0.03, 0.09], color: '#ef3b3b' })
      .add(box(), { at: [0, 0.41, 0], size: [0.09, 0.03, 0.24], color: '#ef3b3b' }),
  energy: (m) =>
    m
      .add(cyl(18), { size: [0.5, 0.86, 0.5], color: '#19c2f0' })
      .add(cyl(18, 0.82), { at: [0, 0.47, 0], size: [0.5, 0.09, 0.5], color: '#dfe7ee' })
      .add(cyl(18), { at: [0, -0.45, 0], size: [0.46, 0.06, 0.46], color: '#b8c3cd' })
      .add(cyl(18), { at: [0, -0.16, 0], size: [0.515, 0.12, 0.515], color: '#ffe14d' })
      .add(box(), { at: [0.03, 0.17, 0.25], size: [0.1, 0.24, 0.05], rot: [0, 0, -0.5], color: '#ffe14d' })
      .add(box(), { at: [-0.02, 0.02, 0.25], size: [0.1, 0.24, 0.05], rot: [0, 0, -0.5], color: '#ffe14d' })
      .add(ring(0.1, 12), { at: [0.05, 0.53, 0], size: 0.15, rot: [H, 0, 0], color: '#8d99a5' }),
  medkit: (m) =>
    m
      .add(box(0.1), { size: [1, 0.68, 0.42], color: '#ee3434' })
      .add(box(0.1), { at: [0, 0, 0], size: [1.03, 0.08, 0.45], color: '#b31f1f' })
      .add(cyl(20), { at: [0, -0.02, 0.21], size: [0.5, 0.05, 0.5], rot: [H, 0, 0], color: '#ffffff' })
      .add(box(), { at: [0, -0.02, 0.24], size: [0.34, 0.12, 0.04], color: '#ee3434' })
      .add(box(), { at: [0, -0.02, 0.24], size: [0.12, 0.34, 0.04], color: '#ee3434' })
      .add(tube([[-0.2, 0.32, 0], [-0.18, 0.48, 0], [0.18, 0.48, 0], [0.2, 0.32, 0]], 0.045), { color: '#3a3f4b' }),
  oxygen: (m) =>
    m
      .add(new CapsuleGeometry(0.25, 0.52, 5, 16), { color: '#ffc62e' })
      .add(cyl(18), { at: [0, -0.1, 0], size: [0.52, 0.09, 0.52], color: '#2c3140' })
      .add(cyl(12), { at: [0, 0.55, 0], size: [0.16, 0.16, 0.16], color: '#9aa6b2' })
      .add(cyl(10), { at: [0, 0.64, 0], size: [0.3, 0.06, 0.3], color: '#ef3b3b' })
      .add(tube([[0.05, 0.55, 0], [0.4, 0.6, 0.05], [0.42, 0.1, 0.1], [0.3, -0.15, 0.2]], 0.04, 20), { color: '#23262f' })
      .add(ball(12, 8), { at: [0.3, -0.18, 0.22], size: 0.2, color: '#454b59' }),
  lifebuoy: (m) => {
    m.add(ring(0.17, 28, 12), { size: 0.92, color: '#ff5b2b' })
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4
      m.add(cyl(14), { at: [Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0], size: [0.345, 0.16, 0.345], rot: [0, 0, a], color: '#ffffff' })
    }
    return m
  },

  // --- Hand (grip at the origin, pointing along +Y) ---
  flashlight: (m) =>
    m
      .add(cyl(14), { at: [0, 0, 0], size: [0.24, 0.62, 0.24], color: '#30343f' })
      .add(cyl(14), { at: [0, -0.22, 0], size: [0.26, 0.07, 0.26], color: '#f2b632' })
      .add(cyl(16, 1.45), { at: [0, 0.4, 0], size: [0.27, 0.22, 0.27], color: '#f2b632' })
      .add(cyl(16), { at: [0, 0.53, 0], size: [0.4, 0.06, 0.4], color: '#30343f' })
      .add(cyl(16), { at: [0, 0.555, 0], size: [0.33, 0.03, 0.33], color: '#fff9c9' })
      .add(box(), { at: [0, 0.1, 0.125], size: [0.08, 0.14, 0.05], color: '#ef3b3b' }),
  flare: (m) =>
    m
      .add(cyl(12), { size: [0.2, 0.8, 0.2], color: '#e33024' })
      .add(cyl(12), { at: [0, -0.37, 0], size: [0.22, 0.09, 0.22], color: '#2b2d36' })
      .add(cyl(12), { at: [0, 0.05, 0], size: [0.205, 0.16, 0.205], color: '#ffe9d1' })
      .add(ball(10, 8), { at: [0, 0.5, 0], size: [0.24, 0.34, 0.24], color: '#ff9a2b' })
      .add(ball(10, 8), { at: [0, 0.48, 0], size: [0.14, 0.24, 0.14], color: '#fff3b0' })
      .add(new ConeGeometry(0.07, 0.24, 8), { at: [0.05, 0.72, 0], rot: [0, 0, -0.2], color: '#ff6a1f' }),
  noodle: (m) =>
    m
      .add(tube([[0, -0.5, 0], [0, 0.2, 0], [0.06, 0.9, 0], [0.3, 1.5, 0]], 0.13, 22, 12), { color: '#ff4fa3' })
      .add(ring(0.16, 14), { at: [0, -0.5, 0], size: 0.19, rot: [H, 0, 0], color: '#ff8cc6' }),
  launcher: (m) =>
    m
      .add(box(0.12), { at: [0, 0.1, 0], size: [0.3, 0.8, 0.36], color: '#6b4be0' })
      .add(cyl(16), { at: [0, 0.62, 0.02], size: [0.32, 0.5, 0.32], color: '#33d6e6' })
      .add(ring(0.16, 18), { at: [0, 0.9, 0.02], size: 0.36, rot: [H, 0, 0], color: '#ffd23e' })
      .add(ball(14, 10), { at: [0, 0.12, 0.3], size: [0.36, 0.36, 0.36], color: '#8ff0ff' })
      .add(box(0.12), { at: [0, -0.2, -0.24], size: [0.2, 0.2, 0.4], color: '#35246f' })
      .add(ball(10, 8), { at: [0.05, 1.1, 0.05], size: 0.2, color: '#d6fbff' })
      .add(ball(10, 8), { at: [-0.08, 1.27, 0], size: 0.12, color: '#d6fbff' }),
  trident: (m) => {
    m.add(cyl(10), { at: [0, 0.2, 0], size: [0.1, 2, 0.1], color: '#f0b013' })
    m.add(box(0.1), { at: [0, 1.2, 0], size: [0.64, 0.1, 0.12], color: '#ffd93b' })
    for (const x of [-0.28, 0, 0.28]) {
      m.add(cyl(8), { at: [x, 1.4, 0], size: [0.08, 0.42, 0.08], color: '#ffd93b' })
      m.add(new ConeGeometry(0.1, x ? 0.26 : 0.36, 4), { at: [x, x ? 1.7 : 1.76, 0], color: '#fff1a0' })
    }
    return m.add(ball(12, 8), { at: [0, 1.06, 0], size: 0.22, color: '#2fd0ff' }).add(ball(10, 8), { at: [0, -0.84, 0], size: 0.18, color: '#ffd93b' })
  },

  // --- Wear (origin = centre of the head, face toward +Z; the head is about 1 wide) ---
  goggles: (m) => {
    m.add(ring(0.07, 24), { at: [0, 0.04, 0], size: [1.1, 1.1, 1.6], rot: [H, 0, 0], color: '#20242e' })
    for (const x of [-0.24, 0.24]) {
      m.add(cyl(18), { at: [x, 0.05, 0.53], size: [0.42, 0.16, 0.34], rot: [H, 0, 0], color: '#ff7a1c' })
      m.add(cyl(18), { at: [x, 0.05, 0.6], size: [0.32, 0.06, 0.24], rot: [H, 0, 0], color: '#58d6ff' })
      m.add(box(), { at: [x - 0.06, 0.09, 0.635], size: [0.05, 0.1, 0.02], rot: [0, 0, 0.5], color: '#e9fbff' })
    }
    return m
  },
  snorkel: (m) => BUILD.goggles(m).add(tube([[0.05, -0.32, 0.6], [0.35, -0.38, 0.55], [0.6, -0.1, 0.25], [0.62, 0.5, 0.05], [0.62, 0.95, -0.05]], 0.065, 26), { color: '#2ee07a' }).add(cyl(12), { at: [0.62, 0.92, -0.05], size: [0.17, 0.16, 0.17], color: '#ff5b2b' }),
  duck: (m) =>
    m
      .add(ball(18, 12), { at: [0, 0.6, -0.05], size: [0.98, 0.5, 0.98], color: '#ffd92e' })
      .add(ball(16, 12), { at: [0, 0.98, 0.14], size: 0.5, color: '#ffd92e' })
      .add(ball(12, 8), { at: [0, 0.94, 0.42], size: [0.3, 0.1, 0.24], color: '#ff8a1c' })
      .add(ball(8, 6), { at: [-0.13, 1.06, 0.34], size: 0.09, color: '#15151c' })
      .add(ball(8, 6), { at: [0.13, 1.06, 0.34], size: 0.09, color: '#15151c' })
      .add(new ConeGeometry(0.14, 0.32, 8), { at: [0, 0.74, -0.52], rot: [-1, 0, 0], color: '#ffc71a' })
      .add(ball(12, 8), { at: [-0.45, 0.62, -0.05], size: [0.14, 0.26, 0.5], color: '#ffc71a' })
      .add(ball(12, 8), { at: [0.45, 0.62, -0.05], size: [0.14, 0.26, 0.5], color: '#ffc71a' }),
  finhat: (m) => {
    const fin = lathe([[0.001, 1.05], [0.1, 0.92], [0.24, 0.6], [0.4, 0.2], [0.44, 0]], 12)
    return m
      .add(ball(18, 10), { at: [0, 0.44, 0], size: [1.12, 0.42, 1.12], color: '#7f93a8' })
      .add(fin, { at: [0, 0.5, -0.08], size: [0.34, 0.95, 1.05], rot: [-0.32, 0, 0], color: '#8fa5bb' })
      .add(ring(0.07, 24), { at: [0, 0.38, 0], size: 1.08, rot: [H, 0, 0], color: '#5b6c80' })
  },
  // Worn round the waist (its own anchor), about 1 across inside.
  floatie: (m) => {
    m.add(ring(0.2, 26, 12), { size: [1.55, 1.55, 1.3], rot: [H, 0, 0], color: '#ffd23e' })
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      m.add(ball(10, 8), { at: [Math.cos(a) * 0.78, 0.19, Math.sin(a) * 0.78], size: [0.3, 0.14, 0.3], color: i % 2 ? '#ff5da2' : '#ffffff' })
    }
    return m
  },
  coin: (m) =>
    m
      .add(cyl(28), { size: [1, 0.16, 1], rot: [H, 0, 0], color: '#f2a90f' })
      .add(ring(0.06, 30), { at: [0, 0, 0.06], size: 0.9, color: '#ffe05a' })
      .add(cyl(28), { at: [0, 0, 0.05], size: [0.8, 0.1, 0.8], rot: [H, 0, 0], color: '#ffc928' })
      .add(star(), { at: [0, 0, 0.1], size: 0.33, color: '#fff3a8' }),
  gift: (m) => chest(m, '#ffc928', '#d98e08'),
  wooden: (m) => chest(m, '#c98945', '#7b4a20'),
  limited: (m) => chest(m, '#d23c2c', '#7a1c14'),
}

function chest(m, color, dark) {
  m.add(box(0.05), { at: [0, -0.18, 0], size: [1.1, 0.52, 0.72], color })
  m.add(cyl(20), { at: [0, 0.1, 0], size: [0.72, 1.1, 0.6], rot: [0, 0, H], color })
  for (const x of [-0.4, 0.4]) {
    m.add(box(0.04), { at: [x, -0.18, 0], size: [0.13, 0.56, 0.78], color: dark })
    m.add(cyl(20), { at: [x, 0.1, 0], size: [0.78, 0.13, 0.67], rot: [0, 0, H], color: dark })
  }
  return m.add(box(0.05), { at: [0, 0.06, 0], size: [1.14, 0.07, 0.76], color: dark }).add(box(0.1), { at: [0, 0.02, 0.38], size: [0.22, 0.26, 0.1], color: '#fff0a0' }).add(ball(8, 6), { at: [0, 0.03, 0.43], size: 0.09, color: '#3a2508' })
}

// A chunky five-pointed star, 2 across, facing +Z.
export function star() {
  const pts = []
  for (let i = 0; i <= 10; i++) pts.push([i % 2 ? 0.45 : 1, 0])
  const g = new ConeGeometry(1, 0.35, 10, 1)
  const a = g.attributes.position
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i)
    const z = a.getZ(i)
    const r = Math.hypot(x, z)
    if (r < 0.5) continue
    const k = Math.round(((Math.atan2(x, z) / Math.PI) * 5 + 10) % 10) % 2 ? 0.45 : 1
    a.setX(i, x * k)
    a.setZ(i, z * k)
  }
  g.rotateX(Math.PI / 2)
  g.rotateZ(Math.PI)
  g.computeVertexNormals()
  return g
}

const cache = new Map()
export function itemGeometry(id) {
  let g = cache.get(id)
  if (!g) {
    if (SKINS[id]) g = miniWorm(id)
    else if (BUILD[id]) g = BUILD[id](new Model()).geometry()
    else return null
    cache.set(id, g)
  }
  return g
}
