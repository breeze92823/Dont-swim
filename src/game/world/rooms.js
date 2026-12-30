// The spawn room and the tunnel: everything that stands still in them, sorted by material.
import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three'
import { CHEST, DESK, DOORWAY, SPAWN_ROOM as R, TUNNEL as T } from '../../shared/game/place.js'
import { DECK } from '../../shared/game/tuning.js'
import { drum, plate } from './signs.js'

const H = Math.PI / 2
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
// Corners gather dark.
const corner = (d) => 1 - 0.42 * Math.exp(-Math.max(0, d) / 0.7)

export function roomLight(x, y, z, nx, ny, nz, out) {
  // One caged lamp over the middle, the bright tunnel through the door, a red bulb above it.
  const door = Math.exp(-((x * x) / 16 + (z - R.z0) ** 2 / 60 + Math.max(0, y - 1) ** 2 / 30))
  const lx = x - 1.5
  const lz = z - 38
  const d = Math.hypot(lx, y - 8.4, lz) || 1
  const facing = 0.35 + 0.65 * clamp01(-(lx * nx + (y - 8.4) * ny + lz * nz) / d)
  const lamp = (facing * 1.05) / (1 + (d / 6.6) ** 2)
  const red = Math.exp(-((x * x) / 9 + (y - 7.6) ** 2 / 7 + (z - R.z0 - 0.5) ** 2 / 7))
  const edge = corner(Math.min(ny > 0.5 ? 9 : y - DECK, Math.abs(nx) > 0.5 ? 9 : R.half - Math.abs(x), nz > 0.5 ? 9 : z - R.z0 + (Math.abs(x) < DOORWAY.half ? 9 : 0), nz < -0.5 ? 9 : R.z1 - z, ny < -0.5 ? 9 : R.height - y))
  const k = (0.105 + 0.4 * lamp + 0.3 * door) * edge
  out[0] = k * 0.97 + red * 0.4
  out[1] = k * 1.02 + red * 0.012
  out[2] = k * 1.05 + red * 0.012
}
export function tunnelLight(x, y, z, nx, ny, nz, out) {
  const inside = Math.abs(x) > T.half + 0.05 && Math.abs(x) < 9 && z > 0
  let k = ny > 0.5 ? 0.8 : ny < -0.4 ? 0.6 : 0.7 + nx * 0.06
  k *= 0.86 + 0.14 * Math.sin(z * 0.5 + 1)
  if (Math.abs(nx) > 0.3 || ny < 0.5) k *= corner(y - DECK) // where the walls meet the floor
  if (inside) k *= 0.42 + 0.3 * clamp01(1 - (Math.abs(x) - T.half) / DESK.deep)
  out[0] = k * 0.94
  out[1] = k
  out[2] = k * 0.985
}

// p: { concrete, rust, steel, wood, plain, tile, sign } Panels, already lit by the functions above.
export function buildSpawnRoom(p) {
  const w = R.half
  const D = R.z1 - R.z0
  const top = R.height - DECK
  const dh = DOORWAY.half
  const C = p.concrete
  const wall = '#c9d0d2'
  C.panel([-w, DECK, R.z0], [1, 0, 0], [0, 0, 1], [0, 1, 0], w * 2, D, '#dfe5e6', 0.9)
  C.panel([-w, R.height, R.z0], [1, 0, 0], [0, 0, 1], [0, -1, 0], w * 2, D, '#a9b1b4', 1.6)
  C.panel([-w, DECK, R.z0], [0, 0, 1], [0, 1, 0], [1, 0, 0], D, top, wall, 0.95)
  C.panel([w, DECK, R.z0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], D, top, wall, 0.95)
  C.panel([-w, DECK, R.z1], [1, 0, 0], [0, 1, 0], [0, 0, -1], w * 2, top, wall, 1.1)
  // The front wall, with the door; its top is tiled like the hall behind it.
  const line = 8.3
  C.panel([-w, DECK, R.z0], [1, 0, 0], [0, 1, 0], [0, 0, 1], w - dh, line - DECK, wall, 0.8)
  C.panel([dh, DECK, R.z0], [1, 0, 0], [0, 1, 0], [0, 0, 1], w - dh, line - DECK, wall, 0.8)
  C.panel([-dh, DOORWAY.height, R.z0], [1, 0, 0], [0, 1, 0], [0, 0, 1], dh * 2, line - DOORWAY.height, wall, 0.6)
  p.roomTile.panel([-w, line, R.z0], [1, 0, 0], [0, 1, 0], [0, 0, 1], w * 2, R.height - line, '#ffffff', 0.8)
  C.shape(new BoxGeometry(w * 2, 0.24, 0.3), [0, line, R.z0 + 0.1], '#8f979a')
  // Through the thick wall
  const thick = R.z0 - T.z1
  C.panel([-dh, DECK, T.z1], [0, 0, 1], [0, 1, 0], [1, 0, 0], thick, DOORWAY.height - DECK, '#8d969a')
  C.panel([dh, DECK, T.z1], [0, 0, 1], [0, 1, 0], [-1, 0, 0], thick, DOORWAY.height - DECK, '#8d969a')
  C.panel([-dh, DOORWAY.height, T.z1], [1, 0, 0], [0, 0, 1], [0, -1, 0], dh * 2, thick, '#8d969a')
  C.panel([-dh, DECK, T.z1], [1, 0, 0], [0, 0, 1], [0, 1, 0], dh * 2, thick, '#b7bfc1')

  const F = R.z0 + 0.34 // pipes on the front wall
  const rusty = '#ffffff'
  const Q = p.rust
  const wheel = (x, y, z, r, turn = 0) => {
    Q.shape(new TorusGeometry(r, r * 0.13, 7, 16), [x, y, z], '#c98f74', { rot: [0, turn, 0], uv: true })
    for (let i = 0; i < 3; i++) Q.shape(new CylinderGeometry(r * 0.08, r * 0.08, r * 2, 5), [x, y, z], '#b98068', { rot: [0, turn, i * 1.047], uv: true })
    Q.shape(new SphereGeometry(r * 0.24, 8, 6), [x, y, z], '#d8a58c', { uv: true })
  }
  for (const s of [-1, 1]) {
    // Frame, and one leaf folded back against the wall
    p.steel.box(s > 0 ? dh - 0.05 : -dh - 0.3, s > 0 ? dh + 0.3 : -dh + 0.05, DECK, DOORWAY.height + 0.35, R.z0 - 0.1, R.z0 + 0.3, '#9aa4a8', 'xXYZ', 1)
    const x0 = s > 0 ? dh + 0.34 : -dh - 2.06
    p.steel.box(x0, x0 + 1.72, DECK + 0.06, DOORWAY.height, R.z0 + 0.32, R.z0 + 0.46, '#c3cbce', 'xXYZ', 0.8)
    for (const y of [1.4, 3.4, 5.6]) p.steel.box(x0 + 0.1, x0 + 1.62, y, y + 0.16, R.z0 + 0.46, R.z0 + 0.54, '#7f898d', 'xXyYZ', 1)
    // Barred with chain once; the ends still hang there
    for (const y of [2.2, 4.4]) for (let i = 0; i < 7; i++) p.steel.shape(new TorusGeometry(0.075, 0.022, 5, 8), [x0 + 0.86 + s * (i - 3) * 0.13, y - 0.05 * Math.sin(i), R.z0 + 0.58], '#6a7276', { rot: [i % 2 ? H : 0, 0, 0], size: [1.35, 1, 1] })

    // Dented tanks
    const tx = s * 6.2
    p.steel.post(tx, 29.6, [[DECK, 1.2], [0.95, 1.27], [1.35, 1.27], [1.5, 1.18], [1.65, 1.27], [2.15, 1.24], [2.3, 1.14], [2.45, 1.25], [2.95, 1.27], [3.1, 1.17], [3.25, 1.24], [3.55, 1.2], [3.8, 1.05], [3.88, 0.5], [3.9, 0.02]], 22, '#d3dadd')
    p.steel.shape(new CylinderGeometry(0.42, 0.5, 0.3, 12), [tx + 0.35, 4, 29.6], '#aeb7ba')
    // Hoses: out of the top, down, and round and round on the floor
    const hose = (pts, r = 0.105) => p.wood.shape(new TubeGeometry(new CatmullRomCurve3(pts.map((q) => new Vector3(tx + s * q[0], q[1], 29.6 + q[2]))), 54, r, 7), [0, 0, 0], '#c2ab62', { uv: true })
    hose([[-0.35, 3.9, 0], [-0.4, 4.9, 0.1], [-1.2, 4.9, 0.5], [-1.9, 3, 1], [-2.3, 1.1, 1.4], [-2.8, 0.82, 2.2], [-1.6, 0.8, 3.4], [0.6, 0.8, 3.2], [1.6, 0.8, 2.2], [3.2, 0.8, 2.8], [4.6, 0.8, 4.6]])
    hose([[-1.15, 2.4, 0.5], [-1.6, 2.5, 0.8], [-1.8, 1.4, 1.1], [-1.4, 0.82, 1.7], [0.4, 0.8, 2.1], [2, 0.8, 1.4], [3, 0.8, 0.4], [4, 0.8, 0.9]], 0.085)

    // Along the side walls: a bundle low down and one high up, with uprights
    for (const [y, r] of [[1.9, 0.13], [2.3, 0.1], [2.66, 0.13], [5.7, 0.17], [6.2, 0.12], [6.75, 0.15]]) {
      const x = s * (w - 0.34 - (y > 5 ? 0.12 : 0))
      const into = s * (w - 1.2 - (y > 5 ? (y - 5) * 0.9 : y * 0.55))
      Q.bentPipe([[x, y, R.z1 - 0.3], [x, y, F + 0.1], [into, y, F], [into, y > 5 ? line - 0.1 : DECK, F]], r, rusty, { bend: 0.6 })
    }
    for (const z of [32.6, 43.6]) Q.bentPipe([[s * (w - 0.3), DECK, z], [s * (w - 0.3), R.height, z]], 0.16, rusty)
    // The front wall, a mirror image on both sides: loops, bends and valves
    Q.bentPipe([[s * 2.75, R.height, F], [s * 2.75, 7.7, F], [s * 4.1, 7.7, F], [s * 4.1, 5.5, F], [s * 5, 5.5, F], [s * 5, 4.3, F], [s * 5.7, 4.3, F], [s * 5.7, 6.4, F], [s * 6.9, 6.4, F], [s * 6.9, 9.6, F], [s * 8.4, 9.6, F], [s * 8.4, R.height, F]], 0.17, rusty)
    Q.bentPipe([[s * 4.2, DECK, F], [s * 4.2, 3.2, F], [s * 7.6, 3.2, F], [s * 7.6, 5.2, F], [s * 9.3, 5.2, F]], 0.14, rusty)
    Q.bentPipe([[s * 3.4, R.height, F + 0.3], [s * 3.4, 9.2, F + 0.3], [s * 5.6, 9.2, F + 0.3], [s * 5.6, 8, F + 0.3], [s * 9.6, 8, F + 0.3]], 0.12, rusty)
    wheel(s * 5.35, 5.1, F + 0.32, 0.36)
    wheel(s * 6.2, 3.2, F + 0.3, 0.3)
    wheel(s * 9.2, 6.2, R.z0 + 0.8, 0.3)
  }
  // Two great pipes across the ceiling
  Q.bentPipe([[-w, 9.7, 35.4], [w, 9.7, 35.4]], 0.34, rusty)
  Q.bentPipe([[-w, 9.2, 43], [w, 10, 41.6]], 0.26, rusty)
  Q.bentPipe([[-4.5, 10.4, R.z0], [-4.5, 10.4, R.z1]], 0.2, rusty)

  // Lamp over the door
  p.steel.shape(new CylinderGeometry(0.2, 0.24, 0.12, 12), [0, 7.92, R.z0 + 0.3], '#4b5356')
  p.glow.shape(new SphereGeometry(0.17, 12, 9), [0, 7.74, R.z0 + 0.32], '#ff4a3c', { size: 1 })
  // The caged lamp in the middle
  p.steel.shape(new CylinderGeometry(0.03, 0.03, 1.6, 5), [1.5, 10.2, 38], '#3b4245')
  p.steel.shape(new CylinderGeometry(0.16, 0.62, 0.42, 12), [1.5, 9.3, 38], '#4a5357')
  p.glow.shape(new SphereGeometry(0.3, 14, 10), [1.5, 9.02, 38], '#fff3d6')

  // Fuse box on the left wall, with a few lights still on
  p.steel.box(-w + 0.3, -w + 0.55, 3.4, 4.5, 30, 31.1, '#7c868a', 'XyYzZ', 1)
  for (const [y, z, c] of [[4.15, 33.45, '#ff4438'], [4.15, 33.75, '#47e36a'], [3.85, 33.45, '#ff4438'], [3.85, 33.75, '#47e36a'], [3.85, 34.05, '#38403f'], [4.15, 34.05, '#ffcf3f']]) p.glow.shape(new SphereGeometry(0.07, 8, 6), [-w + 0.57, y, z - 3.2], c)

  // An old fan in the corner
  p.steel.box(-w, -w + 2.1, DECK, 3.6, R.z1 - 2.1, R.z1, '#6f797d', 'XYz', 0.7)
  p.sign.shape(plate('fan', 1.7, 1.7), [-w + 1.05, 2.2, R.z1 - 2.12], '#ffffff', { rot: [0, Math.PI, 0], uv: true })

  // Quest board on the left wall: a frame of thick rusty pipe, four drums, a lever
  const bz = 36.4
  const bx = -w + 0.42
  for (const dz of [-2.7, 2.7]) {
    Q.box(bx - 0.4, bx + 0.32, DECK, 6.2, bz + dz - 0.34, bz + dz + 0.34, rusty, 'XyYzZ', 0.7)
  }
  Q.box(bx - 0.4, bx + 0.42, 5.35, 6.6, bz - 3.4, bz + 3.4, rusty, 'XyYzZ', 0.7)
  p.sign.shape(plate('quests', 4.8, 0.82), [bx + 0.44, 5.98, bz], '#ffffff', { rot: [0, H, 0], uv: true })
  for (let i = 0; i < 4; i++) p.sign.shape(drum(i ? 'drum' : 'grand', 4.66, 0.46), [bx - 0.14, 4.78 - i * 1.02, bz], '#ffffff', { rot: [0, H, 0], uv: true })
  p.steel.shape(new CylinderGeometry(0.24, 0.24, 0.3, 12), [bx + 0.05, 2.7, bz + 3.6], '#565f63', { rot: [H, 0, 0] })
  p.steel.shape(new CylinderGeometry(0.06, 0.08, 1.7, 8), [bx + 0.05, 3.5, bz + 3.68], '#aab3b6', { rot: [0.16, 0, 0] })
  p.glow.shape(new SphereGeometry(0.19, 12, 9), [bx + 0.05, 4.36, bz + 3.82], '#c02a24')

  // Wall shop on the right
  const sx = w - 0.1
  p.steel.box(sx - 0.2, sx, 2, 5.35, bz - 4.2, bz + 4.2, '#2f3639', 'xyYzZ', 1)
  p.sign.shape(plate('shop', 7.9, 3), [sx - 0.22, 3.66, bz], '#ffffff', { rot: [0, -H, 0], uv: true })
  // A hatch, and a ladder to somewhere
  p.sign.shape(plate('hatch', 1.5, 1.2), [w - 0.04, 2.6, 42.4], '#ffffff', { rot: [0, -H, 0], uv: true })
  for (const dz of [-0.4, 0.4]) p.steel.shape(new CylinderGeometry(0.05, 0.05, 5.4, 6), [w - 0.3, 8.3, 44.6 + dz], '#4a5357')
  for (let i = 0; i < 9; i++) p.steel.shape(new CylinderGeometry(0.035, 0.035, 0.8, 6), [w - 0.3, 5.9 + i * 0.58, 44.6], '#4a5357', { rot: [H, 0, 0] })

  // The Stage Valve on the back wall: one big wheel on a fat pipe
  const vz = R.z1 - 0.55
  Q.bentPipe([[-3, DECK, vz], [-3, 2.9, vz], [3, 2.9, vz], [3, DECK, vz]], 0.36, rusty, { bend: 1 })
  p.steel.shape(new CylinderGeometry(0.62, 0.62, 0.5, 18), [0, 2.9, vz - 0.2], '#8c979b', { rot: [H, 0, 0] })
  p.steel.shape(new TorusGeometry(1.02, 0.11, 9, 28), [0, 2.9, vz - 0.72], '#b5433a')
  for (let i = 0; i < 5; i++) p.steel.shape(new CylinderGeometry(0.06, 0.06, 1, 6), [Math.sin(i * 1.257) * 0.5, 2.9 + Math.cos(i * 1.257) * 0.5, vz - 0.72], '#a03a33', { rot: [0, 0, -i * 1.257] })
  p.steel.shape(new SphereGeometry(0.2, 10, 8), [0, 2.9, vz - 0.74], '#d8c06a')
  p.sign.shape(plate('valve', 2.5, 1.25), [0, 4.9, R.z1 - 0.04], '#ffffff', { rot: [0, Math.PI, 0], uv: true })
}

// The inside of an arched tunnel along Z, with a gap in the right wall if asked.
export function vault(p, x, half, wall, top, z0, z1, gap = null) {
  const len = z1 - z0
  p.panel([x - half, DECK, z0], [0, 0, 1], [0, 1, 0], [1, 0, 0], len, wall - DECK, '#ffffff', 1)
  if (gap) {
    const X = x + half
    const side = (a, b, y0, y1) => p.panel([X, y0, a], [0, 0, 1], [0, 1, 0], [-1, 0, 0], b - a, y1 - y0, '#ffffff', 0.9)
    side(z0, gap.z0, DECK, wall)
    side(gap.z1, z1, DECK, wall)
    side(gap.z0, gap.z1, DECK, gap.y0)
    if (wall > gap.y1) side(gap.z0, gap.z1, gap.y1, wall)
    // The recess behind it
    p.panel([X, gap.y0 - 0.02, gap.z0], [1, 0, 0], [0, 0, 1], [0, 1, 0], gap.deep, gap.z1 - gap.z0, '#ffffff', 0.8)
    p.panel([X, gap.y1, gap.z0], [1, 0, 0], [0, 0, 1], [0, -1, 0], gap.deep, gap.z1 - gap.z0, '#ffffff', 0.8)
    p.panel([X + gap.deep, gap.y0 - 0.9, gap.z0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], gap.z1 - gap.z0, gap.y1 - gap.y0 + 0.9, '#ffffff', 0.8)
    p.panel([X, gap.y0 - 0.02, gap.z0], [1, 0, 0], [0, 1, 0], [0, 0, 1], gap.deep, gap.y1 - gap.y0, '#ffffff', 0.8)
    p.panel([X, gap.y0 - 0.02, gap.z1], [1, 0, 0], [0, 1, 0], [0, 0, -1], gap.deep, gap.y1 - gap.y0, '#ffffff', 0.8)
  } else p.panel([x + half, DECK, z0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], len, wall - DECK, '#ffffff', 1)
  p.panel([x - half, DECK, z0], [1, 0, 0], [0, 0, 1], [0, 1, 0], half * 2, len, '#ffffff', 1)
  const n = 16
  const m = Math.round(len / 1.4)
  const at = p.count
  let run = 0
  let last = null
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (i / n) * Math.PI
    const px = x + Math.cos(a) * half
    const py = wall + Math.sin(a) * (top - wall)
    if (last) run += Math.hypot(px - last[0], py - last[1])
    last = [px, py]
    for (let j = 0; j <= m; j++) p.vertex(px, py, z0 + (len * j) / m, -Math.cos(a), -Math.sin(a), 0, (z0 + (len * j) / m) * p.scale, (wall + run) * p.scale, '#ffffff')
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const k = at + i * (m + 1) + j
      p.idx.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2)
    }
  }
}

export function buildTunnel(p) {
  vault(p.tile, 0, T.half, T.wall, T.height, T.z0, T.z1, DESK)
  const dh = DOORWAY.half
  p.tile.panel([-T.half, DECK, T.z1], [1, 0, 0], [0, 1, 0], [0, 0, -1], T.half - dh, T.height)
  p.tile.panel([dh, DECK, T.z1], [1, 0, 0], [0, 1, 0], [0, 0, -1], T.half - dh, T.height)
  p.tile.panel([-dh, DOORWAY.height, T.z1], [1, 0, 0], [0, 1, 0], [0, 0, -1], dh * 2, T.height)
  // Counter, and what stands on the shelf behind it
  const X = T.half
  p.lit.box(X - 0.16, X + 0.7, DESK.y0 - 0.02, DESK.y0 + 0.09, DESK.z0, DESK.z1, '#8a6a48', 'xXyYzZ', 1)
  const jar = (z, c, h2) => p.lit.shape(new CylinderGeometry(0.13, 0.13, h2, 10), [X + DESK.deep - 0.3, DESK.y0 + 0.62 + h2 / 2, z], c)
  p.lit.box(X + DESK.deep - 0.5, X + DESK.deep, DESK.y0 + 0.56, DESK.y0 + 0.62, DESK.z0 + 0.2, DESK.z1 - 0.2, '#6e5238', 'xyYzZ', 2)
  for (const [z, c, h2] of [[9, '#3f8f8a', 0.36], [9.4, '#c9a640', 0.28], [9.9, '#a8463c', 0.4], [10.5, '#6b8f4a', 0.3], [14.6, '#c9a640', 0.4], [15, '#4a7fa8', 0.3], [15.5, '#a8463c', 0.36], [16, '#3f8f8a', 0.28]]) jar(z, c, h2)
  // Red pad: this is where you stand to be served
  p.lit.box(-1.5, 0.9, DECK, DECK + 0.1, 11, 14, '#d42f2c', 'xXYzZ', 9)

  // The chest: a sea-green strongbox with brass bands
  const c = CHEST
  const y1 = DECK + 0.62
  p.lit.box(c.x - c.w / 2, c.x + c.w / 2, DECK, y1, c.z - c.d / 2, c.z + c.d / 2, '#2f6e6a', 'xXYzZ', 1)
  p.lit.shape(new CylinderGeometry(c.w / 2, c.w / 2, c.d, 18, 1, false, 0, Math.PI), [c.x, y1, c.z], '#3a807b', { rot: [H, 0, H], size: [0.78, 1, 1] })
  for (const dz of [-0.72, 0, 0.72]) {
    p.lit.box(c.x - c.w / 2 - 0.03, c.x + c.w / 2 + 0.03, DECK, y1, c.z + dz - 0.08, c.z + dz + 0.08, '#c9a24a', 'xXYzZ', 1)
    p.lit.shape(new CylinderGeometry(c.w / 2 + 0.03, c.w / 2 + 0.03, 0.16, 18, 1, false, 0, Math.PI), [c.x, y1, c.z + dz], '#c9a24a', { rot: [H, 0, H], size: [0.78, 1, 1] })
  }
  p.lit.box(c.x - c.w / 2 - 0.04, c.x + c.w / 2 + 0.04, y1 - 0.06, y1 + 0.04, c.z - c.d / 2 - 0.03, c.z + c.d / 2 + 0.03, '#b28d3c', 'xXyYzZ', 1)
  p.lit.shape(new CylinderGeometry(0.13, 0.13, 0.1, 12), [c.x - c.w / 2 - 0.06, y1 - 0.12, c.z], '#ead08a', { rot: [0, 0, H] })
  for (const dz of [-0.36, 0.36]) p.sign.shape(plate('mark', 0.46, 0.46), [c.x - c.w / 2 - 0.012, DECK + 0.28, c.z + dz], '#ffffff', { rot: [0, -H, 0], uv: true })

  // "No swimming", at the water's edge
  p.lit.post(-3.4, -8.2, [[DECK, 0.05], [3.3, 0.05]], 7, '#5a6265')
}
