// Builds static scenery: add() parts, build() one mesh per group with light, colour and texture
// baked into its vertices. Hundreds of parts, a handful of draw calls.
import { BoxGeometry, Color, CylinderGeometry, Euler, Matrix4, Mesh, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BufferAttribute } from 'three'
import { lightAt } from './light.js'
import { cellUV } from './atlas.js'

const m = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const p = new Vector3()
const s = new Vector3()
const n = new Vector3()
const c = new Color()
const rgb = [0, 0, 0]

// Shared primitives; parts are always cloned from these.
const cache = new Map()
const memo = (key, make) => cache.get(key) || cache.set(key, make()).get(key)
export const box = (bevel = 0.06) => memo(`b${bevel}`, () => bevelBox(bevel))
export const cyl = (sides = 14, top = 1) => memo(`c${sides},${top}`, () => new CylinderGeometry(0.5 * top, 0.5, 1, sides))
export const ball = (w = 14, h = 10) => memo(`s${w},${h}`, () => new SphereGeometry(0.5, w, h))
export const ring = (tube = 0.12, sides = 16, tubeSides = 7) => memo(`t${tube},${sides}`, () => new TorusGeometry(0.5, tube, tubeSides, sides))

// A unit box with cut edges, so props catch light on their rims instead of looking like placeholders.
function bevelBox(b) {
  if (!b) return new BoxGeometry(1, 1, 1)
  const g = new BoxGeometry(1, 1, 1, 3, 3, 3)
  const a = g.attributes.position
  const near = 0.5 - b
  const snap = (v) => (Math.abs(v) > 0.4 ? v : Math.sign(v) * near)
  for (let i = 0; i < a.count; i++) {
    let v = [a.getX(i), a.getY(i), a.getZ(i)].map(snap)
    // Push the edge vertices in a little: a rounded corner.
    const edges = v.filter((t) => Math.abs(t) > 0.49).length
    if (edges > 1) v = v.map((t) => (Math.abs(t) > 0.49 ? Math.sign(t) * (0.5 - b * (edges === 3 ? 0.42 : 0.29)) : t))
    a.setXYZ(i, ...v)
  }
  g.computeVertexNormals()
  // Average normals across faces at shared points, so the bevels shade softly.
  const key = (i) => `${a.getX(i).toFixed(3)},${a.getY(i).toFixed(3)},${a.getZ(i).toFixed(3)}`
  const sum = new Map()
  const no = g.attributes.normal
  for (let i = 0; i < a.count; i++) {
    const k = key(i)
    const v = sum.get(k) || new Vector3()
    sum.set(k, v.add(new Vector3(no.getX(i), no.getY(i), no.getZ(i))))
  }
  for (let i = 0; i < a.count; i++) {
    const v = sum.get(key(i)).clone().normalize()
    no.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

export function matrix({ at = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1], order = 'YXZ' }) {
  e.set(rot[0], rot[1], rot[2], order)
  const sz = typeof size === 'number' ? [size, size, size] : size
  return new Matrix4().compose(p.set(...at), q.setFromEuler(e), s.set(...sz))
}

export class Bake {
  constructor() {
    this.groups = new Map()
    this.base = new Matrix4() // set to place a whole prop
  }

  // Runs fn with everything it adds moved to `at`, turned by `yaw`.
  place(at, yaw, fn) {
    const before = this.base
    this.base = before.clone().multiply(matrix({ at, rot: [0, yaw, 0] }))
    fn()
    this.base = before
  }

  // o: { at, rot, size, color, cell (atlas name), glow (0-1: how much it ignores the light), group, uv: false }
  add(geometry, o) {
    const g = geometry.clone()
    if (g.index && g.attributes.uv === undefined) throw new Error('part without uv')
    m.multiplyMatrices(this.base, matrix(o))
    g.applyMatrix4(m)
    paint(g, o.color ?? '#ffffff', o.glow ?? 0, o.dim ?? 1)
    if (o.uv !== false) cellUV(g, o.cell ?? 'plain')
    const key = o.group ?? 'main'
    if (!this.groups.has(key)) this.groups.set(key, [])
    this.groups.get(key).push(g)
    return this
  }

  build(parent, materials) {
    for (const [key, parts] of this.groups) {
      const mesh = new Mesh(merge(parts), materials[key.split(':')[0]] ?? materials.main)
      mesh.name = `static ${key}`
      mesh.matrixAutoUpdate = false
      parent.add(mesh)
    }
    this.groups.clear()
  }
}

// Bakes light x colour into the geometry's vertex colours (world-space positions).
export function paint(g, color, glow = 0, dim = 1) {
  c.set(color)
  const a = g.attributes.position
  const no = g.attributes.normal
  const out = new Float32Array(a.count * 3)
  for (let i = 0; i < a.count; i++) {
    n.set(no.getX(i), no.getY(i), no.getZ(i))
    lightAt(a.getX(i), a.getY(i), a.getZ(i), n.x, n.y, n.z, rgb)
    // Form shading: tops lighter, undersides darker, so shapes read even in flat light.
    const form = dim * (0.86 + 0.2 * n.y + 0.06 * n.x)
    out[i * 3] = c.r * (glow + (1 - glow) * Math.min(1.25, rgb[0] * form * 1.12))
    out[i * 3 + 1] = c.g * (glow + (1 - glow) * Math.min(1.25, rgb[1] * form * 1.12))
    out[i * 3 + 2] = c.b * (glow + (1 - glow) * Math.min(1.25, rgb[2] * form * 1.12))
  }
  g.setAttribute('color', new BufferAttribute(out, 3))
}

export function merge(parts) {
  const same = parts.every((g) => !!g.index === !!parts[0].index)
  const list = same ? parts : parts.map((g) => (g.index ? g.toNonIndexed() : g))
  const out = mergeGeometries(list)
  for (const g of parts) g.dispose()
  out.computeBoundingSphere()
  return out
}

// A small model in its own space (items, monster, moving props): flat colours in the vertices, lit
// by the scene's one cheap light pair.
export class Model {
  constructor() {
    this.parts = []
  }
  add(geometry, o) {
    const g = geometry.clone()
    g.applyMatrix4(matrix(o))
    c.set(o.color ?? '#ffffff')
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(col, i * 3)
    g.setAttribute('color', new BufferAttribute(col, 3))
    g.deleteAttribute('uv')
    this.parts.push(g)
    return this
  }
  geometry() {
    return merge(this.parts)
  }
}
