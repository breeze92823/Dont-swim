// Everything standing in the hall: stalls, tree, crates, gift chest, fountains, boarded-up doors.
// Static parts go into the bake; what moves is returned.
import { ConeGeometry, CylinderGeometry, Group } from 'three'
import { HALL, SPOTS } from '../shared/layout.js'
import { addBox, addPole } from '../collide.js'
import { mulberry32 } from '../textures.js'
import { Bake, ball, box, cyl, ring } from './bake.js'
import { star } from './items.js'

const H = Math.PI / 2

function stall(bake, at, yaw, colors, counter) {
  const [main, stripe, dark] = colors
  bake.place([at[0], 0, at[1]], yaw, () => {
    const add = (g, o) => bake.add(g, { group: 'main:stalls', ...o })
    for (const x of [-1.75, 1.75]) for (const z of [-1.25, 1.25]) add(box(0.08), { at: [x, 1.75, z], size: [0.2, 3.5, 0.2], cell: 'stone', color: '#ffffff' })
    // Counter: three tiled sides round a carpet.
    if (counter) {
      add(box(0.03), { at: [0, 0.32, 0], size: [3.7, 0.64, 2.7], cell: 'stone', color: '#f2f2ee' })
      add(box(0.02), { at: [0, 0.67, 0], size: [3.3, 0.08, 2.3], color: counter, cell: 'cloth' })
    } else {
      add(box(0.04), { at: [0, 0.6, 0.9], size: [3.7, 1.2, 0.75], cell: 'stone', color: '#f2f2ee' })
      add(box(0.04), { at: [0, 1.26, 0.9], size: [3.95, 0.14, 1], color: main, cell: 'cloth' })
    }
    // Striped awning, sloping to the front, with a scalloped edge.
    const n = 9
    for (let i = 0; i < n; i++) {
      const x = -2.2 + (i + 0.5) * (4.4 / n)
      const color = i % 2 ? stripe : main
      add(box(0.02), { at: [x, 3.72, 0], size: [4.4 / n + 0.005, 0.13, 3.5], rot: [0.2, 0, 0], color, cell: 'cloth' })
      add(cyl(12), { at: [x, 3.28, 1.72], size: [4.4 / n, 0.09, 0.42], rot: [H, 0, 0], color })
    }
    add(box(0.04), { at: [0, 4.06, -1.72], size: [4.5, 0.2, 0.2], color: dark })
  })
}

function tree(bake, x, z) {
  const rand = mulberry32(12)
  bake.place([x, 0, z], 0, () => {
    const add = (g, o) => bake.add(g, { group: 'main:tree', ...o })
    add(cyl(12, 0.8), { at: [0, 0.7, 0], size: [1.3, 1.5, 1.3], cell: 'wood', color: '#8a5030' })
    const tiers = [[3.3, 2.7, 2.2], [2.75, 2.5, 3.9], [2.15, 2.3, 5.5], [1.5, 2.1, 7], [0.85, 1.7, 8.4]]
    tiers.forEach(([r, h, y], i) => {
      const cone = new ConeGeometry(r, h, 16, 1)
      const a = cone.attributes.position
      // Drooping, uneven branches.
      for (let j = 0; j < a.count; j++) if (a.getY(j) < 0) a.setY(j, a.getY(j) + (j % 2 ? 0.34 : -0.1))
      cone.computeVertexNormals()
      add(cone, { at: [0, y, 0], rot: [0, i * 0.7, 0], cell: 'leaf', color: i % 2 ? '#2f8a48' : '#35994f' })
      const baubles = 9 - i
      for (let j = 0; j < baubles; j++) {
        const t = 0.12 + rand() * 0.5
        const ang = (j / baubles) * Math.PI * 2 + i
        const rr = r * (1 - t) + 0.02
        const color = ['#ff3b3b', '#ffb52e', '#38b6ff', '#ff6fd0', '#ffe14d'][Math.floor(rand() * 5)]
        const big = rand() > 0.55
        add(ball(8, 6), { at: [Math.cos(ang) * rr, y - h / 2 + t * h + 0.1, Math.sin(ang) * rr], size: big ? 0.36 : 0.14, color, glow: big ? 0.25 : 0.95 })
      }
      if (i < 4) {
        // A stocking or candy cane per tier.
        const ang = i * 1.9 + 0.6
        const at = [Math.cos(ang) * r * 0.86, y - h * 0.3, Math.sin(ang) * r * 0.86]
        add(box(0.12), { at, size: [0.26, 0.5, 0.2], rot: [0, -ang, 0], color: '#e02f2f' })
        add(box(0.12), { at: [at[0], at[1] + 0.27, at[2]], size: [0.33, 0.15, 0.27], rot: [0, -ang, 0], color: '#ffffff' })
        add(box(0.12), { at: [at[0] + Math.cos(ang) * 0.13, at[1] - 0.2, at[2] + Math.sin(ang) * 0.13], size: [0.44, 0.22, 0.2], rot: [0, -ang, 0], color: '#e02f2f' })
      }
    })
    add(star(), { at: [0, 9.6, 0], size: 0.62, color: '#ffd93b', glow: 0.8, uv: true })
    add(star(), { at: [0, 9.6, -0.02], size: 0.62, rot: [0, Math.PI, 0], color: '#ffd93b', glow: 0.8 })
    // Presents underneath.
    for (const [px, pz, s, a, b] of [[1.6, 1.4, 0.8, '#e23c6d', '#fff2a8'], [2.3, 0.3, 0.55, '#3f8cff', '#ffffff'], [-1.5, 1.8, 0.65, '#35c46a', '#ff5252']]) {
      add(box(0.05), { at: [px, s / 2, pz], size: s, rot: [0, px, 0], color: a })
      add(box(0.05), { at: [px, s / 2, pz], size: [s * 1.03, s * 1.03, s * 0.2], rot: [0, px, 0], color: b })
      add(ring(0.2, 10), { at: [px, s + 0.08, pz], size: [0.3, 0.22, 0.3], rot: [0, px, 0], color: b })
    }
  })
  addPole(x, z, 1.5, 0, 9, 2.7)
}

// A long open crate with its lid thrown back; returns the lid so it can swing.
function crate(bake, spot, cell, dark, glow, material) {
  const x = -27.2
  bake.place([x, 0, spot.z], H, () => {
    const add = (g, o) => bake.add(g, { group: 'main:crates', ...o })
    for (const z of [-0.95, 0.95]) add(box(0.03), { at: [0, 0.62, z], size: [5.2, 1.24, 0.2], cell })
    for (const sx of [-2.5, 2.5]) add(box(0.03), { at: [sx, 0.62, 0], size: [0.2, 1.24, 2.1], cell })
    add(box(0), { at: [0, 0.32, 0], size: [5, 0.1, 1.8], color: glow, glow: 0.55 })
    for (const sx of [-2.55, 0, 2.55]) for (const z of [-1.02, 1.02]) add(box(0.05), { at: [sx, 0.62, z], size: [0.3, 1.34, 0.16], color: dark, cell: 'wood' })
  })
  addBox(x, spot.z, 2.2, 5.4, 0, 1.25)
  const lid = new Bake()
  lid.base = bakeAt(x - 1.05, 1.24, spot.z)
  lid.add(box(0.03), { at: [0, 0.1, 1.05], size: [5.3, 0.2, 2.2], cell })
  for (const sx of [-2.55, 0, 2.55]) lid.add(box(0.05), { at: [sx, 0.22, 1.05], size: [0.3, 0.1, 2.3], color: dark, cell: 'wood' })
  return hinged(lid, x - 1.05, 1.24, spot.z, H, material)
}

// Bakes in place (for the light), then moves the geometry back so it turns about its hinge.
const bakeAt = (x, y, z, yaw = H) => {
  const g = new Group()
  g.position.set(x, y, z)
  g.rotation.y = yaw
  g.updateMatrix()
  return g.matrix.clone()
}
function hinged(bake, x, y, z, yaw, material) {
  const holder = new Group()
  holder.position.set(x, y, z)
  holder.rotation.y = yaw
  holder.updateMatrix()
  const pivot = new Group()
  bake.build(pivot, { main: material })
  for (const mesh of pivot.children) {
    mesh.geometry.applyMatrix4(holder.matrix.clone().invert())
    mesh.geometry.computeBoundingSphere()
  }
  holder.add(pivot)
  return { holder, pivot }
}

function giftChest(bake, material) {
  const { x, z } = SPOTS.gift
  const at = [x, 0, z - 0.9]
  const yaw = 0.35
  const add = (b, o, g = box(0.04)) => b.add(g, { group: b === bake ? 'main:gift' : 'main', ...o })
  bake.place(at, yaw, () => {
    for (const s of [-0.95, 0.95]) add(bake, { at: [0, 0.62, s], size: [3.2, 1.2, 0.2], cell: 'gold', glow: 0.35 })
    for (const s of [-1.5, 1.5]) add(bake, { at: [s, 0.62, 0], size: [0.2, 1.2, 2], cell: 'gold', glow: 0.35 })
    add(bake, { at: [0, 0.4, 0], size: [2.9, 0.1, 1.8], color: '#fff2a0', glow: 0.9 })
    for (const s of [-1.05, 1.05]) add(bake, { at: [s, 0.62, 0], size: [0.34, 1.28, 2.14], cell: 'gold', color: '#ffcf60', glow: 0.35 })
    add(bake, { at: [0, 1.18, 0.98], size: [3.35, 0.16, 0.26], cell: 'gold', color: '#ffe08a', glow: 0.4 })
    add(bake, { at: [0, 0.95, 1.08], size: [0.62, 0.72, 0.16], cell: 'gold', color: '#fff0b0', glow: 0.5 }, box(0.12))
    add(bake, { at: [0, 0.95, 1.17], size: [0.18, 0.3, 0.05], color: '#6b4300' }, box(0.12))
  })
  addBox(x, z - 0.9, 3.2, 2.4, 0, 1.6)
  // The rounded lid.
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const hx = at[0] - s * 0.98
  const hz = at[2] - c * 0.98
  const lid = new Bake()
  lid.base = bakeAt(hx, 1.26, hz, yaw)
  const half = new CylinderGeometry(1, 1, 1, 18, 1, false, 0, Math.PI)
  half.rotateZ(H)
  for (const [px, w, r, tint] of [[0, 3.1, 1, '#ffffff'], [-1.05, 0.34, 1.06, '#ffcf60'], [1.05, 0.34, 1.06, '#ffcf60'], [-1.5, 0.22, 1.08, '#ffe08a'], [1.5, 0.22, 1.08, '#ffe08a']]) {
    lid.add(half, { at: [px, 0, 0.98], size: [w, r * 0.86, r], cell: 'gold', color: tint, glow: 0.35 })
  }
  lid.add(box(0), { at: [0, 0, 0.98], size: [3, 0.05, 1.8], color: '#8a5a10' })
  return hinged(lid, hx, 1.26, hz, yaw, material)
}

function fountains(bake) {
  bake.place([24.2, 0, HALL.minZ + 1.05], 0, () => {
    const add = (g, o) => bake.add(g, { group: 'main:n', cell: 'stone', ...o })
    add(box(0.03), { at: [0, 1.25, 0], size: [6.4, 2.5, 1.9], color: '#dfe5e6' })
    add(box(0.05), { at: [0, 2.55, 0], size: [6.8, 0.24, 2.1], color: '#f2f6f6' })
    for (const x of [-1.6, 1.6]) {
      add(box(0.02), { at: [x, 1.3, 0.97], size: [1.7, 1.2, 0.06], cell: 'grate', color: '#ffffff' })
      add(cyl(18), { at: [x, 2.7, 0.1], size: [1.5, 0.12, 1.5], color: '#9fb0b5' })
      add(cyl(12, 0.6), { at: [x, 3.05, -0.35], size: [0.55, 0.7, 0.55], color: '#cfd8da' })
      add(ball(12, 8), { at: [x, 3.45, -0.35], size: 0.5, color: '#e6eded' })
      add(cyl(8), { at: [x, 3.2, 0.05], size: [0.13, 0.6, 0.13], rot: [1.2, 0, 0], color: '#8fa0a6' })
    }
  })
  addBox(24.2, HALL.minZ + 1.05, 6.6, 2, 0, 3)
}

function boardedDoors(bake) {
  const rand = mulberry32(5)
  for (const z of [-19, -10.2, -2.2, 5.2]) {
    bake.place([HALL.minX, 0, z], H, () => {
      const add = (g, o) => bake.add(g, { group: 'main:w', ...o })
      add(box(0), { at: [0, 2.6, 0.03], size: [4, 5.2, 0.06], color: '#07070a' })
      for (const x of [-2.1, 2.1]) add(box(0.05), { at: [x, 2.65, 0.1], size: [0.34, 5.5, 0.4], color: '#17171b' })
      add(box(0.05), { at: [0, 5.35, 0.1], size: [4.54, 0.34, 0.4], color: '#17171b' })
      add(box(0), { at: [0, 2.6, 0.08], size: [3.7, 4.9, 0.02], color: '#e8d6a0', glow: 0.1, dim: 0.5 })
      for (let i = 0; i < 8; i++) {
        const tone = ['#a8653a', '#8a5a2a', '#b98a3c', '#7d4426'][Math.floor(rand() * 4)]
        add(box(0.03), { at: [rand() * 0.3 - 0.15, 0.5 + i * 0.62, 0.2 + (i % 3) * 0.07], size: [4.4 + rand() * 0.5, 0.62, 0.12], rot: [0, 0, (rand() - 0.5) * 0.3], cell: 'wood', color: tone })
      }
    })
  }
}

export function buildProps(bake, material) {
  // Medic: yellow awning over a red carpet. Equipment: purple. Both open toward their glowing ring.
  stall(bake, [10.2, -3.4], 0, ['#f5b81f', '#fff6df', '#c98806'], '#e03030')
  for (const x of [-1.75, 1.75]) for (const z of [-1.25, 1.25]) addPole(10.2 + x, -3.4 + z, 0.14, 0, 3.5)
  addBox(10.2, -3.4, 3.7, 2.7, 0, 0.68)
  stall(bake, [-18.2, 12.4], H, ['#a349e6', '#f7ecff', '#6c22ab'], null)
  addBox(-17.3, 12.4, 0.95, 3.9, 0, 1.3)
  for (const z of [-1.75, 1.75]) for (const x of [-1.25, 1.25]) addPole(-18.2 + x, 12.4 + z, 0.14, 0, 3.5)
  tree(bake, -25, 8.4)
  fountains(bake)
  boardedDoors(bake)
  // Leaderboard frames
  for (const [x, w] of [[18.4, 4.3], [25.2, 4.3], [-23.6, 4.6]]) {
    bake.place([x, 0, HALL.maxZ], Math.PI, () => {
      bake.add(box(0.03), { group: 'main:s', at: [0, 5.4, 0.1], size: [w + 0.5, 8.7, 0.2], color: '#1b1b22' })
      for (const s of [-1, 1]) bake.add(box(0.05), { group: 'main:s', at: [s * (w / 2 + 0.3), 5.4, 0.16], size: [0.22, 9, 0.3], cell: 'gold', color: '#d9a531' })
      for (const y of [0.95, 9.85]) bake.add(box(0.05), { group: 'main:s', at: [0, y, 0.16], size: [w + 0.8, 0.24, 0.32], cell: 'gold', color: '#d9a531' })
    })
  }
  // The monster pad's little signpost
  bake.place([4.6, 0, 16.4], Math.PI, () => {
    for (const x of [-1.9, 1.9]) bake.add(cyl(10), { group: 'main:s', at: [x, 1.5, 0], size: [0.16, 3, 0.16], cell: 'rust' })
  })
  return {
    crateLid: crate(bake, SPOTS.crate, 'crate', '#7d4a1e', '#ffd87a', material),
    limitedLid: crate(bake, SPOTS.limited, 'redcrate', '#5a130d', '#ff9a4a', material),
    giftLid: giftChest(bake, material),
  }
}
