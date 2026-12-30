// The eight party doors: signs with live status, glowing squares, and chains that rattle and drop.
import { CanvasTexture, Color, DoubleSide, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, BufferAttribute, BufferGeometry, SRGBColorSpace } from 'three'
import { DOOR, DOORS, SPOTS, padCentre } from '../shared/layout.js'
import { PARTY } from '../shared/economy.js'
import { addBox } from '../collide.js'
import { Model, box, cyl, ring } from './bake.js'
import { text } from './labels.js'
import { poster } from './photo.js'

export const doorTitle = (d) => `${d.difficulty.toUpperCase()}${d.mode === 'lightsOut' ? ' LIGHTS OUT' : ''}`
const TITLE_COLOR = { normal: { easy: '#3fd43f', medium: '#ffa21f', hard: '#ff3636' }, lightsOut: { easy: '#ffb02a', medium: '#ff3a2a', hard: '#c01818' } }
const PAD_COLOR = { normal: { easy: '#1dff66', medium: '#ffe81a', hard: '#ff1f1f' }, lightsOut: { easy: '#ffe81a', medium: '#ff1f1f', hard: '#e01010' } }

const yawOf = (d) => (d.nz ? 0 : -Math.PI / 2)
const o = new Object3D()

function padGeometry() {
  // Four flared walls fading upward, a solid rim, and a faint floor.
  const pos = []
  const col = []
  const quad = (a, b, c2, d, la, lb) => {
    for (const [p, l] of [[a, la], [b, la], [c2, lb], [a, la], [c2, lb], [d, lb]]) {
      pos.push(...p)
      col.push(1, 1, 1, l)
    }
  }
  const h = 0.5
  const f = 0.56
  for (let i = 0; i < 4; i++) {
    const r = (x, z) => [[x, z], [-z, x], [-x, -z], [z, -x]][i]
    const P = (x, y, z) => {
      const [a, b] = r(x, z)
      return [a, y, b]
    }
    quad(P(-h, 0.02, h), P(h, 0.02, h), P(f, 1, f), P(-f, 1, f), 0.75, 0)
    quad(P(-h, 0.03, h), P(h, 0.03, h), P(h - 0.045, 0.03, h - 0.045), P(-h + 0.045, 0.03, h - 0.045), 1, 1)
  }
  quad([-h, 0.015, -h], [h, 0.015, -h], [h, 0.015, h], [-h, 0.015, h], 0.1, 0.1)
  return fadeGeometry(pos, col)
}
function ringGeometry() {
  const pos = []
  const col = []
  const n = 40
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const b = ((i + 1) / n) * Math.PI * 2
    const p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]
    const quad = (A, B, C, D, l0, l1) => {
      for (const [v, l] of [[A, l0], [B, l0], [C, l1], [A, l0], [C, l1], [D, l1]]) {
        pos.push(...v)
        col.push(1, 1, 1, l)
      }
    }
    quad(p(a, 0.5, 0.02), p(b, 0.5, 0.02), p(b, 0.56, 1), p(a, 0.56, 1), 0.8, 0)
    quad(p(a, 0.5, 0.03), p(b, 0.5, 0.03), p(b, 0.45, 0.03), p(a, 0.45, 0.03), 1, 1)
    quad(p(a, 0.45, 0.015), p(b, 0.45, 0.015), [0, 0.015, 0], [0, 0.015, 0], 0.16, 0.06)
  }
  return fadeGeometry(pos, col)
}
function fadeGeometry(pos, col) {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4))
  return g
}

function chainGeometry() {
  const m = new Model()
  const W = DOOR.width * 0.62
  const H = DOOR.height * 0.46
  const links = 9
  const len = Math.hypot(W, H) * 2
  for (const s of [-1, 1]) {
    const a = Math.atan2(H, W * s)
    for (let i = 0; i < links; i++) {
      const t = (i + 0.5) / links - 0.5
      // Every other link stands on edge; a little sag in the middle.
      m.add(ring(0.17, 12, 7), {
        at: [Math.cos(a) * len * t, Math.sin(a) * len * t - 0.12 * (1 - 4 * t * t), s * 0.09],
        rot: [i % 2 ? Math.PI / 2 : 0, 0, a],
        order: 'ZXY',
        size: [(len / links) * 1.12, 0.42, 0.62],
        color: ['#c8a088', '#b98a70', '#d8b6a2'][i % 3],
      })
    }
  }
  const lock = [
    [box(0.12), { at: [0, -0.62, 0.32], size: [1.1, 0.96, 0.42], color: '#d8a15a' }],
    [box(0.12), { at: [0, -0.62, 0.32], size: [1.16, 0.16, 0.46], color: '#b57c3a' }],
    [cyl(14), { at: [0, -0.56, 0.54], size: [0.27, 0.06, 0.27], rot: [Math.PI / 2, 0, 0], color: '#17120d' }],
    [box(0.02), { at: [0, -0.77, 0.54], size: [0.14, 0.3, 0.06], color: '#17120d' }],
    [ring(0.14, 18, 8), { at: [0, -0.12, 0.32], size: [0.72, 0.86, 0.7], color: '#a9a5a0' }],
  ]
  for (const [g, opt] of lock) m.add(g, opt)
  return m.geometry()
}

export function buildDoors(scene, renderer) {
  const art = { normal: poster(renderer, false), lightsOut: poster(renderer, true) }

  // --- Signs ---
  const SIGN = [4.3, 4.5]
  const signs = DOORS.map((d) => {
    const c = Object.assign(document.createElement('canvas'), { width: 344, height: 360 })
    const ctx = c.getContext('2d')
    const map = new CanvasTexture(c)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 4
    const dim = d.mode === 'lightsOut' ? '#c9c9d2' : '#ffffff'
    const mesh = new Mesh(new PlaneGeometry(...SIGN), new MeshBasicMaterial({ map, color: dim }))
    mesh.position.set(d.x + d.nx * 0.16, 8.15, d.z + d.nz * 0.16)
    mesh.rotation.y = yawOf(d)
    mesh.rotation.x = 0
    scene.add(mesh)
    let shown = ''
    const paint = (count, status) => {
      ctx.fillStyle = '#080a16'
      ctx.fillRect(0, 0, 344, 360)
      ctx.strokeStyle = '#1e2338'
      ctx.lineWidth = 8
      ctx.strokeRect(4, 4, 336, 352)
      text(ctx, doorTitle(d), 172, 34, 44, TITLE_COLOR[d.mode][d.difficulty], { max: 316, line: 0.12 })
      ctx.drawImage(art[d.mode], 16, 60, 312, 176)
      text(ctx, `${count}/${PARTY.maxPlayers}`, 172, 272, 58, '#ffffff', { line: 0.12 })
      text(ctx, status, 172, 326, 29, '#ffffff', { max: 316, line: 0, outline: '' })
      map.needsUpdate = true
    }
    return {
      set(count, status) {
        const key = `${count}|${status}`
        if (key === shown) return
        shown = key
        paint(count, status)
      },
      repaint() {
        const [count, status] = shown.split('|')
        paint(count, status)
      },
    }
  })

  // --- Glowing squares and rings: one draw call each ---
  const glow = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide })
  const pads = new InstancedMesh(padGeometry(), glow, DOORS.length)
  const rings = [
    { ...SPOTS.medic, color: '#ffc21a' },
    { ...SPOTS.equipment, color: '#b026ff' },
    { ...SPOTS.monster, color: '#ff5f9e' },
  ]
  const ringMesh = new InstancedMesh(ringGeometry(), glow, rings.length)
  DOORS.forEach((d, i) => pads.setColorAt(i, new Color(PAD_COLOR[d.mode][d.difficulty])))
  rings.forEach((r, i) => ringMesh.setColorAt(i, new Color(r.color)))
  pads.frustumCulled = ringMesh.frustumCulled = false
  scene.add(pads, ringMesh)
  const pulse = new Float32Array(DOORS.length + rings.length) // 1 right after someone steps on, fading

  // --- Chains ---
  const chains = new InstancedMesh(chainGeometry(), new MeshLambertMaterial({ vertexColors: true }), DOORS.length)
  chains.frustumCulled = false
  scene.add(chains)
  const lock = DOORS.map(() => ({ locked: true, shake: 0, drop: 0 }))
  // Nobody walks through a doorway: joining a party carries the player in, leaving carries them out.
  for (const d of DOORS) addBox(d.x, d.z, d.nz ? DOOR.width : 0.6, d.nz ? 0.6 : DOOR.width, 0, DOOR.height).noCamera = true
  DOORS.forEach((d, i) => chains.setColorAt(i, new Color(d.mode === 'lightsOut' ? '#6d6266' : '#ffffff')))
  let moving = true

  const api = {
    signs,
    setDoor(i, count, status, seconds) {
      signs[i].set(count, status === 'open' ? `Join! Starting in ${seconds}s` : status === 'teleporting' ? 'Teleporting...' : 'Touch to create a party')
    },
    // Locked by wins? `animate` lets the chains fall instead of vanishing.
    setLocked(i, locked, animate) {
      if (lock[i].locked === locked) return false
      lock[i].locked = locked
      lock[i].drop = locked ? 0 : animate ? 0.001 : 1
      moving = true
      return true
    },
    rattle(i) {
      lock[i].shake = 1
      moving = true
    },
    touch: (i) => (pulse[i] = 1),
    touchRing: (name) => (pulse[DOORS.length + ['medic', 'equipment', 'monster'].indexOf(name)] = 1),
    update(dt, time) {
      for (let i = 0; i < DOORS.length; i++) {
        const c = padCentre(DOORS[i])
        pulse[i] = Math.max(0, pulse[i] - dt * 1.6)
        o.position.set(c.x, 0, c.z)
        o.rotation.set(0, 0, 0)
        o.scale.set(DOOR.pad, 0.78 + Math.sin(time * 2.2 + i * 0.9) * 0.16 + pulse[i] * 1.4, DOOR.pad)
        o.updateMatrix()
        pads.setMatrixAt(i, o.matrix)
      }
      pads.instanceMatrix.needsUpdate = true
      for (let i = 0; i < rings.length; i++) {
        const k = DOORS.length + i
        pulse[k] = Math.max(0, pulse[k] - dt * 1.6)
        o.position.set(rings[i].x, 0, rings[i].z)
        o.rotation.set(0, time * 0.6, 0)
        o.scale.set(rings[i].radius * 2, 0.95 + Math.sin(time * 2 + i * 2) * 0.2 + pulse[k] * 1.3, rings[i].radius * 2)
        o.updateMatrix()
        ringMesh.setMatrixAt(i, o.matrix)
      }
      ringMesh.instanceMatrix.needsUpdate = true
      if (!moving) return
      moving = false
      for (let i = 0; i < DOORS.length; i++) {
        const l = lock[i]
        const d = DOORS[i]
        l.shake = Math.max(0, l.shake - dt * 2)
        if (l.drop > 0 && l.drop < 1) l.drop = Math.min(1, l.drop + dt * 1.1)
        if (l.shake || (l.drop > 0 && l.drop < 1)) moving = true
        const s = l.shake * l.shake
        const fall = l.drop * l.drop
        o.position.set(d.x + d.nx * (0.42 + fall * 1.2), 2.65 - fall * 3.4, d.z + d.nz * (0.42 + fall * 1.2))
        o.rotation.set(fall * 1.2, yawOf(d), Math.sin(time * 46) * 0.05 * s + fall * 0.5, 'YXZ')
        o.position.y += Math.sin(time * 61) * 0.05 * s
        o.scale.setScalar(l.drop >= 1 ? 0 : 1)
        o.updateMatrix()
        chains.setMatrixAt(i, o.matrix)
      }
      chains.instanceMatrix.needsUpdate = true
    },
  }
  DOORS.forEach((d, i) => api.setDoor(i, 0, 'idle', 0))
  return api
}
