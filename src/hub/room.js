// The hall itself: tiled walls with door holes, the floor with its grass and paths, the little rooms
// behind the doors, black window panels and the ceiling.
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { DOOR, DOORS, HALL, SPAWN } from '../shared/layout.js'
import { addBox } from '../collide.js'
import { box, cyl, merge, paint } from './bake.js'
import { TILES, floorMask, grassTexture, tileTexture } from './atlas.js'

const TILE = 0.42 // m per wall tile
const UV = 1 / (TILE * TILES)

// A flat tiled rectangle: corner o, along u (unit) and up/along v (unit), cut into ~1 m cells for the
// baked light, minus `holes` { u0, u1, v0, v1 }.
function panel(o, u, v, n, w, h, holes = [], cell = 1.1) {
  const cuts = (len, extra) => {
    const at = [...new Set([0, len, ...extra])].sort((a, b) => a - b)
    const out = [0]
    for (let i = 1; i < at.length; i++) {
      const steps = Math.max(1, Math.round((at[i] - at[i - 1]) / cell))
      for (let j = 1; j <= steps; j++) out.push(at[i - 1] + ((at[i] - at[i - 1]) * j) / steps)
    }
    return out
  }
  const us = cuts(w, holes.flatMap((x) => [x.u0, x.u1]))
  const vs = cuts(h, holes.flatMap((x) => [x.v0, x.v1]))
  const pos = []
  const nor = []
  const uv = []
  const idx = []
  for (const b of vs) {
    for (const a of us) {
      const x = o[0] + u[0] * a + v[0] * b
      const y = o[1] + u[1] * a + v[1] * b
      const z = o[2] + u[2] * a + v[2] * b
      pos.push(x, y, z)
      nor.push(...n)
      // World-aligned, so tiles line up round corners.
      uv.push((Math.abs(n[0]) > 0.5 ? z : x) * UV, (Math.abs(n[1]) > 0.5 ? z : y) * UV)
    }
  }
  const W = us.length
  for (let j = 0; j < vs.length - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const cu = (us[i] + us[i + 1]) / 2
      const cv = (vs[j] + vs[j + 1]) / 2
      if (holes.some((x) => cu > x.u0 && cu < x.u1 && cv > x.v0 && cv < x.v1)) continue
      const a = j * W + i
      idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  // Wind it to face the way it should.
  const cx = u[1] * v[2] - u[2] * v[1]
  const cy = u[2] * v[0] - u[0] * v[2]
  const cz = u[0] * v[1] - u[1] * v[0]
  if (cx * n[0] + cy * n[1] + cz * n[2] < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    g.setIndex(idx)
  }
  paint(g, '#ffffff')
  return g
}

export const POOL = { x0: -17, x1: 14, z0: 17.5, rim: 1.5, water: 1.12 }

export function buildRoom(scene, bake) {
  const { minX, maxX, minZ, maxZ, height } = HALL
  const W = maxX - minX
  const D = maxZ - minZ
  const half = DOOR.width / 2
  const Y = [0, 1, 0]
  const parts = []
  const hole = (at) => ({ u0: at - half, u1: at + half, v0: 0, v1: DOOR.height })
  const north = DOORS.filter((d) => d.nz)
  const east = DOORS.filter((d) => d.nx)
  parts.push(panel([minX, 0, minZ], [1, 0, 0], Y, [0, 0, 1], W, height, north.map((d) => hole(d.x - minX))))
  parts.push(panel([maxX, 0, minZ], [0, 0, 1], Y, [-1, 0, 0], D, height, east.map((d) => hole(d.z - minZ))))
  parts.push(panel([minX, 0, minZ], [0, 0, 1], Y, [1, 0, 0], D, height, [], 1.6))
  parts.push(panel([minX, 0, maxZ], [1, 0, 0], Y, [0, 0, -1], W, height, [], 1.6))

  // The little rooms.
  const rw = DOOR.roomWidth
  const rd = DOOR.roomDepth
  const rh = DOOR.height + 0.25
  for (const d of DOORS) {
    const n = [d.nx, 0, d.nz]
    const s = [Math.abs(d.nz), 0, Math.abs(d.nx)] // along the wall
    const inn = [-d.nx, 0, -d.nz]
    const c = [d.x - (s[0] * rw) / 2, 0, d.z - (s[2] * rw) / 2]
    const far = [c[0] + inn[0] * rd, 0, c[2] + inn[2] * rd]
    const end = [c[0] + s[0] * rw, 0, c[2] + s[2] * rw]
    parts.push(panel(far, s, Y, n, rw, rh)) // back
    parts.push(panel(c, inn, Y, s, rd, rh))
    parts.push(panel(end, inn, Y, s.map((v) => -v), rd, rh))
    parts.push(panel(c, s, inn, [0, 1, 0], rw, rd)) // floor
    parts.push(panel([c[0], rh, c[2]], s, inn, [0, -1, 0], rw, rd))
    // The back of the hall wall, seen from inside.
    parts.push(panel(c, s, Y, n.map((v) => -v), rw, rh, [{ u0: rw / 2 - half, u1: rw / 2 + half, v0: 0, v1: DOOR.height }]))
    furnish(bake, d)
    // Walls round the room and beside the door.
    const cx = d.x - (d.nx * rd) / 2
    const cz = d.z - (d.nz * rd) / 2
    const side = (rw + 0.4) / 2
    addBox(cx + s[0] * side, cz + s[2] * side, s[0] ? 0.4 : rd, s[0] ? rd : 0.4, 0, rh)
    addBox(cx - s[0] * side, cz - s[2] * side, s[0] ? 0.4 : rd, s[0] ? rd : 0.4, 0, rh)
    addBox(d.x - d.nx * (rd + 0.2), d.z - d.nz * (rd + 0.2), s[0] ? rw : 0.4, s[0] ? 0.4 : rw, 0, rh)
    addBox(d.x - d.nx * 3, d.z - d.nz * 3, 6, 6, rh, rh + 0.4)
  }
  wallColliders(north.map((d) => d.x), minX, maxX, (a, b, y0, y1) => addBox((a + b) / 2, minZ - 0.25, b - a, 0.5, y0, y1))
  wallColliders(east.map((d) => d.z), minZ, maxZ, (a, b, y0, y1) => addBox(maxX + 0.25, (a + b) / 2, 0.5, b - a, y0, y1))
  addBox(minX - 0.5, 0, 1, D, 0, height)
  addBox(0, maxZ + 0.5, W, 1, 0, height)
  addBox(0, 0, W, D, height, height + 1)

  // Raised pool wall, tiled.
  const { x0, x1, z0, rim } = POOL
  parts.push(panel([x0, 0, z0], [1, 0, 0], Y, [0, 0, -1], x1 - x0, rim))
  parts.push(panel([x0, 0, z0], [0, 0, 1], Y, [-1, 0, 0], maxZ - z0, rim))
  parts.push(panel([x1, 0, z0], [0, 0, 1], Y, [1, 0, 0], maxZ - z0, rim))
  parts.push(panel([x0, rim, z0], [1, 0, 0], [0, 0, 1], Y, x1 - x0, 0.7))
  parts.push(panel([x0, rim, z0], [1, 0, 0], [0, 0, 1], Y, 0.7, maxZ - z0))
  parts.push(panel([x1 - 0.7, rim, z0], [1, 0, 0], [0, 0, 1], Y, 0.7, maxZ - z0))
  addBox((x0 + x1) / 2, (z0 + maxZ) / 2, x1 - x0, maxZ - z0, 0, rim + 0.6).noCamera = true

  const tiles = tileTexture()
  const walls = new Mesh(merge(parts), new MeshBasicMaterial({ map: tiles, vertexColors: true }))
  walls.name = 'walls'
  walls.matrixAutoUpdate = false
  scene.add(walls)
  scene.add(buildFloor(tiles))
  panels(bake)
}

function wallColliders(doors, from, to, add) {
  let a = from
  for (const d of [...doors].sort((p, q) => p - q)) {
    add(a, d - DOOR.width / 2, 0, HALL.height)
    add(d - DOOR.width / 2, d + DOOR.width / 2, DOOR.height, HALL.height)
    a = d + DOOR.width / 2
  }
  add(a, to, 0, HALL.height)
}

// Lockers down one side, a shutter between rusty pipes at the back, a lamp and a poster.
function furnish(bake, d) {
  const yaw = d.nz ? 0 : -Math.PI / 2
  const lo = d.mode === 'lightsOut'
  bake.place([d.x, 0, d.z], yaw, () => {
    const D = DOOR.roomDepth
    const X = DOOR.roomWidth / 2
    const group = d.nz ? 'main:n' : 'main:e'
    const add = (g, o) => bake.add(g, { group, ...o })
    const side = DOORS.indexOf(d) % 2 ? 1 : -1
    for (let i = 0; i < 3; i++) add(box(0.02), { at: [side * (X - 0.45), 1.75, -1.35 - i * 1.75], size: [0.9, 3.5, 1.7], cell: 'locker', color: '#ffffff' })
    add(box(0.03), { at: [side * (X - 0.45), 3.62, -3.1], size: [1, 0.22, 5.3], color: '#24508f' })
    // Shutter
    add(box(0.01), { at: [-side * 0.4, 1.75, -D + 0.12], size: [3.6, 3.5, 0.2], cell: 'shutter', color: '#e8e2d2' })
    add(box(0.05), { at: [-side * 0.4, 3.75, -D + 0.3], size: [4, 0.55, 0.5], color: lo ? '#8a2a1a' : '#c89a2a', cell: 'gold' })
    for (const x of [-2.3, 1.5]) {
      add(cyl(10), { at: [-side * x - (side > 0 ? 0.8 : -0.8), 2.7, -D + 0.35], size: [0.34, 5.4, 0.34], cell: 'rust' })
      add(cyl(10), { at: [-side * x - (side > 0 ? 0.8 : -0.8), 1.1, -D + 0.35], size: [0.48, 0.2, 0.48], cell: 'rust', color: '#b08070' })
    }
    add(cyl(10), { at: [0, 4.75, -D + 0.45], size: [0.3, DOOR.roomWidth, 0.3], rot: [0, 0, Math.PI / 2], cell: 'rust' })
    // Bench and poster on the free side
    add(box(0.05), { at: [-side * (X - 0.45), 0.62, -3.2], size: [0.75, 0.16, 3], cell: 'wood' })
    for (const z of [-2, -4.4]) add(box(0.05), { at: [-side * (X - 0.45), 0.3, z], size: [0.55, 0.6, 0.16], color: '#6b727a' })
    add(box(0), { at: [-side * (X - 0.04), 2.8, -3], size: [0.05, 1.1, 1.7], cell: 'poster', color: '#ffffff' })
    // Lamp
    add(box(0.1), { at: [0, DOOR.height + 0.1, -3], size: [0.6, 0.18, 2.4], color: '#50555c' })
    add(box(0.1), { at: [0, DOOR.height - 0.02, -3], size: [0.42, 0.12, 2.1], color: lo ? '#ff4a3a' : '#fff8e0', glow: 1 })
    // Black door frame
    for (const x of [-1, 1]) add(box(0.05), { at: [x * (DOOR.width / 2 + 0.12), DOOR.height / 2, 0.08], size: [0.34, DOOR.height + 0.3, 0.5], color: '#17171b' })
    add(box(0.05), { at: [0, DOOR.height + 0.12, 0.08], size: [DOOR.width + 0.58, 0.34, 0.5], color: '#17171b' })
  })
}

// Black window panels: one high above every door, two rows along the bare walls.
function panels(bake) {
  const add = (x, y, z, yaw, w, h) => {
    const group = `main:${Math.abs(yaw) > 3 ? 's' : yaw > 0 ? 'w' : yaw < 0 ? 'e' : 'n'}`
    bake.place([x, y, z], yaw, () => {
      bake.add(box(0), { group, at: [0, 0, 0.02], size: [w, h, 0.05], cell: 'panel', color: '#ffffff' })
      bake.add(box(0.02), { group, at: [0, h / 2 + 0.09, 0.07], size: [w + 0.36, 0.18, 0.16], color: '#2b2c31' })
      bake.add(box(0.02), { group, at: [0, -h / 2 - 0.09, 0.07], size: [w + 0.36, 0.18, 0.16], color: '#2b2c31' })
    })
  }
  const { minX, maxX, minZ, maxZ } = HALL
  for (const d of DOORS) add(d.x, 13.6, d.z, d.nz ? 0 : -Math.PI / 2, 4.6, 4.6)
  add(22, 13.6, minZ, 0, 4.6, 4.6)
  for (const z of [19.5]) for (const y of [6.3, 13.6]) add(maxX, y, z, -Math.PI / 2, 4.4, 4.2)
  for (const z of [-21, -12, -3, 6, 15, 22]) add(minX, 13.6, z, Math.PI / 2, 4.6, 4.6)
  for (const x of [-22, -10, 0, 10, 22]) add(x, 15.5, maxZ, Math.PI, 5, 3.6)
}

function grass(ctx) {
  // Four lawns with the paths and the round spawn point left free.
  for (const [x, z, w, h] of LAWNS) ctx.fillRect(x, z, w, h)
  // The corner by the drinking fountains.
  ctx.beginPath()
  ctx.moveTo(HALL.maxX, HALL.minZ)
  ctx.arc(HALL.maxX, HALL.minZ, 11.5, Math.PI / 2, Math.PI)
  ctx.fill()
  ctx.fillStyle = 'rgb(0,255,0)'
  ctx.beginPath()
  ctx.arc(SPAWN.x, SPAWN.z, 6.4, 0, 7)
  ctx.fill()
}

function buildFloor(tiles) {
  const W = HALL.maxX - HALL.minX
  const D = HALL.maxZ - HALL.minZ
  const g = new PlaneGeometry(W, D, Math.round(W * 0.9), Math.round(D * 0.9)).rotateX(-Math.PI / 2)
  paint(g, '#ffffff')
  const a = g.attributes.position
  for (let i = 0; i < a.count; i++) g.attributes.uv.setXY(i, a.getX(i) * UV, a.getZ(i) * UV)
  const mask = floorMask(HALL, grass, (blob) => {
    for (const d of DOORS) blob(d.x + d.nx * 0.2, d.z + d.nz * 0.2, d.nz ? 4 : 1.4, d.nz ? 1.4 : 4, 0.4)
    blob(-1.5, 17.4, 18, 2.2, 0.6) // pool wall
    blob(10.2, -3.4, 3.2, 3.2, 0.6) // medic
    blob(-18.2, 12.4, 4.2, 2.8, 0.6) // equipment
    blob(-25, 8.4, 4.2, 4.2, 0.65) // tree
    blob(2.6, -8.4, 2.6, 2, 0.65) // gift
    blob(-26.4, -2.2, 2.2, 4, 0.65) // crates
    blob(-26.4, -10.2, 2.2, 4, 0.65)
    blob(24.2, -24.8, 5.5, 2, 0.6) // fountains
    for (const [x, z, rx, rz] of [[0, -26, 31, 1.6], [30, 0, 1.6, 27], [-30, 0, 2, 27], [0, 26, 31, 2]]) blob(x, z, rx, rz, 0.45)
  })
  const material = new MeshBasicMaterial({ map: tiles, vertexColors: true })
  const lawn = grassTexture()
  material.onBeforeCompile = (s) => {
    s.uniforms.uLawn = { value: lawn }
    s.uniforms.uMask = { value: mask }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHall;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvHall = vec2((position.x - ${HALL.minX.toFixed(1)}) / ${W.toFixed(1)}, (position.z - ${HALL.minZ.toFixed(1)}) / ${D.toFixed(1)});`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uLawn;\nuniform sampler2D uMask;\nvarying vec2 vHall;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 mask = texture2D(uMask, vHall).rg;
        float edge = max(fwidth(mask.r), 0.02);
        vec3 lawnColor = texture2D(uLawn, vHall * vec2(16.0, 14.0)).rgb * 1.25;
        diffuseColor.rgb = mix(diffuseColor.rgb, lawnColor, smoothstep(0.5 - edge, 0.5 + edge, mask.r)) * mask.g;`,
      )
  }
  material.userData.extra = [lawn, mask]
  const mesh = new Mesh(g, material)
  mesh.name = 'floor'
  mesh.matrixAutoUpdate = false
  return mesh
}

const LAWNS = [
  [-26, -12.5, 20, 14.5],
  [-2, -12.5, 19, 14.5],
  [-26, 6, 20, 10.5],
  [-2, 6, 19, 6],
]
export function onGrass(x, z) {
  if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 6.4) return false
  if (Math.hypot(x - HALL.maxX, z - HALL.minZ) < 11.5) return true
  return LAWNS.some(([a, b, w, h]) => x > a && x < a + w && z > b && z < b + h)
}
